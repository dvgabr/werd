import { getDb } from './index';
import { entityPredicate, remoteWrite } from './sync-sql';
import { isDeviceSetting, isUserTable, pickSyncRow, syncKeys, entityKeyValues } from '../sync/entities';
import { resumeCapture, serializeLocalWrite, suspendCapture } from './sync-write';
import type { RemoteChange, SyncOp } from '../sync/types';

/**
 * The local outbox, read and written (Stage 6 Phase B). Every function here is
 * local: nothing in this file can reach a network, so tracking worship never
 * depends on a server being up.
 */

type Row = Record<string, unknown>;

function mapOp(r: Row): SyncOp {
  return {
    id: String(r.id),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    op: String(r.op) as SyncOp['op'],
    payload: r.payload == null ? null : String(r.payload),
    createdAt: String(r.created_at),
    retryCount: Number(r.retry_count ?? 0),
    status: String(r.status) as SyncOp['status'],
    lastError: r.last_error == null ? null : String(r.last_error),
  };
}

export async function enqueue(op: SyncOp): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO sync_ops (id, entity_type, entity_id, op, payload, created_at, retry_count, status, last_error)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    op.id,
    op.entityType,
    op.entityId,
    op.op,
    op.payload,
    op.createdAt,
    op.retryCount,
    op.status,
    op.lastError,
  );
}

export async function enqueueMany(ops: SyncOp[]): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const op of ops) {
        await db.runAsync(
          `INSERT OR REPLACE INTO sync_ops (id, entity_type, entity_id, op, payload, created_at, retry_count, status, last_error)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          op.id,
          op.entityType,
          op.entityId,
          op.op,
          op.payload,
          op.createdAt,
          op.retryCount,
          op.status,
          op.lastError,
        );
      }
    });
  });
}

export async function pendingOps(includeConflicts = false): Promise<SyncOp[]> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    const rows = await db.getAllAsync<Row>(`SELECT q.*, v.version FROM sync_ops q
      LEFT JOIN sync_row_version v ON q.entity_type=v.entity_type AND q.entity_id=v.entity_id
      WHERE q.status='pending'
        AND (? OR NOT EXISTS (SELECT 1 FROM sync_conflicts c WHERE q.entity_type=c.entity_type AND q.entity_id=c.entity_id))
        AND NOT EXISTS (SELECT 1 FROM sync_ops n WHERE q.entity_type=n.entity_type AND q.entity_id=n.entity_id
          AND n.rowid > q.rowid AND n.status IN ('pending','failed'))
      ORDER BY q.rowid ASC`, includeConflicts ? 1 : 0);
    const ops: SyncOp[] = [];
    for (const row of rows) {
      const op = mapOp(row);
      const table = op.entityType;
      if (!isUserTable(table) || (table === 'settings' && isDeviceSetting(op.entityId))) {
        await db.runAsync("UPDATE sync_ops SET status='failed', last_error='unsupported-legacy-entity' WHERE id=?", op.id);
        continue;
      }
      if (Number(row.payload_format) === 0) {
        const source = op.payload ? JSON.parse(op.payload) as Row : {};
        const predicate = entityPredicate(table, op.entityId);
        // Old queue payloads were model objects. SQLite has the canonical
        // snake_case row, including the ID used by natural-key upserts.
        const persisted = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE ${predicate.sql}`, ...predicate.params);
        if (op.op === 'upsert' && !persisted) {
          await db.runAsync("UPDATE sync_ops SET status='failed', last_error='legacy-row-missing' WHERE id=?", op.id);
          continue;
        }
        const data = pickSyncRow(table, persisted ?? source);
        entityKeyValues(table, op.entityId).forEach((key, i) => { data[syncKeys(table)[i]] = key; });
        // Legacy deletes only had the key. If there is an existing server row,
        // the RPC updates it in-place; an absent row is already deleted.
        data.updated_at ??= op.createdAt;
        data.rev = Math.max(Number(data.rev ?? 0), 1);
        data.deleted_at = op.op === 'delete' ? op.createdAt : null;
        op.payload = JSON.stringify(data);
        await db.runAsync('UPDATE sync_ops SET payload=?, payload_format=1 WHERE id=?', op.payload, op.id);
      }
      ops.push({ ...op, baseVersion: row.version == null ? '0' : String(row.version) });
    }
    return ops;
  });
}

export async function acceptVersion(op: SyncOp, version: string, written?: RemoteChange): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      const newer = await db.getFirstAsync(`SELECT id FROM sync_ops WHERE entity_type=? AND entity_id=?
        AND rowid > (SELECT rowid FROM sync_ops WHERE id=?) AND status IN ('pending','failed')`, op.entityType, op.entityId, op.id);
      // An accepted merge can add fields to our row. Never replace an edit
      // written while the request was in flight, or recreate a local delete.
      if (!newer && written?.op === 'upsert' && isUserTable(op.entityType)) {
        const statement = remoteWrite(op.entityType, written);
        await db.runAsync(suspendCapture);
        await db.runAsync(statement.sql, ...(statement.params as never[]));
        await db.runAsync(resumeCapture);
      }
      await db.runAsync(`INSERT INTO sync_row_version (entity_type,entity_id,version) VALUES (?,?,?)
        ON CONFLICT(entity_type,entity_id) DO UPDATE SET version=excluded.version`, op.entityType, op.entityId, version);
      await db.runAsync(`UPDATE sync_ops SET status='sent',last_error=NULL WHERE entity_type=? AND entity_id=?
        AND rowid <= (SELECT rowid FROM sync_ops WHERE id=?)`, op.entityType, op.entityId, op.id);
    });
  });
}

export async function pendingCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM sync_ops WHERE status = 'pending'");
  return row?.n ?? 0;
}

export async function markFailed(ids: string[], error: string): Promise<void> {
  if (!ids.length) return;
  await serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      for (const id of ids) {
        await db.runAsync(
          "UPDATE sync_ops SET retry_count = retry_count + 1, last_error = ?, status = CASE WHEN retry_count + 1 >= 10 THEN 'failed' ELSE 'pending' END WHERE id = ?",
          error,
          id,
        );
      }
    });
  });
}

/** Drops operations that already reached the server, so the table does not grow forever. */
export async function pruneSent(): Promise<number> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    const result = await db.runAsync("DELETE FROM sync_ops WHERE status = 'sent'");
    return result.changes;
  });
}
