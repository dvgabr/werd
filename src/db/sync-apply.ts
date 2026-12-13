import { serializeSync } from '../sync/exclusive';
import { getDb } from './index';
import { entityPredicate, remoteWrite } from './sync-sql';
import { resumeCapture, serializeLocalWrite, suspendCapture } from './sync-write';
import { isDeviceSetting, isUserTable } from '../sync/entities';
import { decideBetween, mergeFirstRecord, stateFromRow } from '../sync/cas';
import { planApply, keyOf } from '../sync/apply';
import type { LocalState } from '../sync/conflicts';
import type { RemoteChange, SyncOp } from '../sync/types';

type Row = Record<string, unknown>;
export type ApplyResult = { written: number; tombstoned: number; conflicts: number };
export type StoredConflict = { id: string; entityType: string; entityId: string; local: LocalState; remote: RemoteChange };
type Db = Awaited<ReturnType<typeof getDb>>;

async function remember(db: Db, entityType: string, entityId: string, version?: string) {
  if (!version) return;
  await db.runAsync(`INSERT INTO sync_row_version (entity_type, entity_id, version) VALUES (?,?,?)
    ON CONFLICT(entity_type, entity_id) DO UPDATE SET version = excluded.version`, entityType, entityId, version);
}

async function saveConflict(db: Db, local: LocalState, remote: RemoteChange) {
  await db.runAsync(`INSERT INTO sync_conflicts (id, entity_type, entity_id, local_json, remote_json, created_at, remote_version)
    VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET local_json=excluded.local_json,
    remote_json=excluded.remote_json, remote_version=excluded.remote_version, created_at=excluded.created_at`,
  keyOf(remote.entityType, remote.entityId), remote.entityType, remote.entityId, JSON.stringify(local), remote.payload,
  new Date().toISOString(), remote.serverVersion ?? null);
}

const rowState = (change: RemoteChange) => stateFromRow(JSON.parse(change.payload ?? '{}'));

async function supersede(db: Db, change: RemoteChange) {
  await db.runAsync("UPDATE sync_ops SET status='sent' WHERE entity_type=? AND entity_id=?", change.entityType, change.entityId);
  await db.runAsync('DELETE FROM sync_conflicts WHERE entity_type=? AND entity_id=?', change.entityType, change.entityId);
}

async function apply(db: Db, change: RemoteChange) {
  if (!isUserTable(change.entityType)) return;
  const statement = remoteWrite(change.entityType, change);
  await db.runAsync(statement.sql, ...(statement.params as never[]));
  await remember(db, change.entityType, change.entityId, change.serverVersion);
  await supersede(db, change);
}

export async function applyRemoteChanges(changes: RemoteChange[], force = false): Promise<ApplyResult> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    const result: ApplyResult = { written: 0, tombstoned: 0, conflicts: 0 };
    await db.withTransactionAsync(async () => {
      await db.runAsync(suspendCapture);
      for (const change of changes) {
        const table = change.entityType;
        if (!isUserTable(table) || (table === 'settings' && isDeviceSetting(change.entityId))) continue;
        const predicate = entityPredicate(table, change.entityId);
        const row = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE ${predicate.sql}`, ...predicate.params);
        const previous = await db.getFirstAsync<{ version: string }>(
          'SELECT version FROM sync_row_version WHERE entity_type=? AND entity_id=?', table, change.entityId);
        if (!force && previous && change.serverVersion && BigInt(previous.version) >= BigInt(change.serverVersion)) continue;
        const openConflict = await db.getFirstAsync<{ remote_version: string | null }>(
          'SELECT remote_version FROM sync_conflicts WHERE entity_type=? AND entity_id=?', table, change.entityId);
        if (!force && openConflict) {
          if (!openConflict.remote_version || (change.serverVersion && BigInt(change.serverVersion) > BigInt(openConflict.remote_version))) {
            await saveConflict(db, row ? stateFromRow(row) : rowState(change), change);
          }
          continue;
        }
        const queued = await db.getFirstAsync<SyncOp>(`SELECT id,op,payload FROM sync_ops
          WHERE entity_type=? AND entity_id=? AND status IN ('pending','failed') ORDER BY rowid DESC LIMIT 1`, table, change.entityId);
        if (queued) Object.assign(queued, { entityType: table, entityId: change.entityId, baseVersion: previous?.version ?? '0' });
        const local = queued?.payload && queued.op === 'delete' ? stateFromRow(JSON.parse(queued.payload)) : row ? stateFromRow(row) : null;
        const plan = planApply({ changes: [change], local: local ? new Map([[keyOf(table, change.entityId), local]]) : new Map() });
        const decision = force ? 'take-remote' : queued?.payload
          ? decideBetween(queued as SyncOp, change)
          : plan.write.length ? 'take-remote' : plan.conflicts.length ? 'needs-user' : 'keep-local';
        const merged = !force && queued && decision !== 'needs-user' ? mergeFirstRecord(queued, change, decision === 'take-remote' ? 'remote' : 'local') : null;
        if (merged) {
          await db.runAsync('UPDATE sync_ops SET payload=?, payload_format=1 WHERE id=?', merged.payload, merged.id);
          await remember(db, table, change.entityId, change.serverVersion);
        } else if (decision === 'take-remote') {
          await apply(db, change);
          result[change.op === 'delete' ? 'tombstoned' : 'written'] += 1;
        } else if (decision === 'needs-user') {
          await saveConflict(db, local ?? rowState(change), change);
          result.conflicts += 1;
        } else {
          await remember(db, table, change.entityId, change.serverVersion);
        }
      }
      await db.runAsync(resumeCapture);
    });
    return result;
  });
}

export async function recordPushConflict(op: SyncOp, current: RemoteChange) {
  return serializeLocalWrite(async () => {
    await saveConflict(await getDb(), stateFromRow(JSON.parse(op.payload ?? '{}')), current);
  });
}

export async function listConflicts(): Promise<StoredConflict[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM sync_conflicts ORDER BY created_at DESC LIMIT 100');
  return rows.map((r) => {
    const remote = (r.remote_json ? JSON.parse(String(r.remote_json)) : {}) as Row;
    return {
      id: String(r.id), entityType: String(r.entity_type), entityId: String(r.entity_id),
      local: r.local_json ? JSON.parse(String(r.local_json)) : stateFromRow({}),
      remote: {
        entityType: String(r.entity_type), entityId: String(r.entity_id),
        op: remote.deleted_at ? 'delete' : 'upsert', payload: r.remote_json == null ? null : String(r.remote_json),
        updatedAt: String(remote.updated_at ?? ''), rev: Number(remote.rev ?? 0),
        serverVersion: r.remote_version == null ? undefined : String(r.remote_version),
      },
    };
  });
}

/** Keep the local operation eligible to push against the specific version shown. */
export async function dismissConflict(id: string, version?: string): Promise<void> {
  return serializeSync(() => serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<{ entity_type: string; entity_id: string; remote_version: string | null }>(
        'SELECT entity_type, entity_id, remote_version FROM sync_conflicts WHERE id=?', id);
      if (!row || (row.remote_version ?? undefined) !== version) return;
      await remember(db, row.entity_type, row.entity_id, row.remote_version ?? undefined);
      await db.runAsync('DELETE FROM sync_conflicts WHERE id=?', id);
    });
  }));
}

export async function takeRemoteConflict(conflict: StoredConflict): Promise<void> {
  await serializeSync(async () => {
    const current = (await listConflicts()).find((item) => item.id === conflict.id);
    if (!current || current.remote.serverVersion !== conflict.remote.serverVersion) return;
    await applyRemoteChanges([conflict.remote], true);
  });
}
