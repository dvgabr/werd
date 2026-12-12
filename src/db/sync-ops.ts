import { getDb } from './index';
import { collapsePending } from '../sync/outbox';
import type { SyncOp } from '../sync/types';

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
}

export async function pendingOps(): Promise<SyncOp[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>("SELECT * FROM sync_ops WHERE status = 'pending' ORDER BY created_at ASC LIMIT 500");
  return collapsePending(rows.map(mapOp));
}

export async function pendingCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM sync_ops WHERE status = 'pending'");
  return row?.n ?? 0;
}

export async function markSent(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const id of ids) await db.runAsync("UPDATE sync_ops SET status = 'sent', last_error = NULL WHERE id = ?", id);
  });
}

export async function markFailed(ids: string[], error: string): Promise<void> {
  if (!ids.length) return;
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
}

/** Drops operations that already reached the server, so the table does not grow forever. */
export async function pruneSent(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM sync_ops WHERE status = 'sent'");
  await db.runAsync("DELETE FROM sync_ops WHERE status = 'sent'");
  return row?.n ?? 0;
}
