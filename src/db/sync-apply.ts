import { getDb } from './index';
import { USER_TABLES } from './tables';
import { keyOf, planApply } from '../sync/apply';
import type { LocalState } from '../sync/conflicts';
import type { RemoteChange } from '../sync/types';

/**
 * Writing what came back from the cloud into SQLite (Stage 6 Phase D).
 *
 * Local rows keep their identity: the remote row is written with the same id, so
 * a record created on another device becomes the same record here. Deletes are
 * tombstones (`deleted_at`), never a vanished row. Anything ambiguous goes to
 * `sync_conflicts` and stays there until the user decides.
 */

type Row = Record<string, unknown>;

function localState(row: Row): LocalState {
  return {
    rev: Number(row.rev ?? 0),
    updatedAt: row.updated_at == null ? null : String(row.updated_at),
    deletedAt: row.deleted_at == null ? null : String(row.deleted_at),
  };
}

export async function loadLocalStates(entityType: string, ids: string[]): Promise<Map<string, LocalState>> {
  const out = new Map<string, LocalState>();
  if (!ids.length) return out;
  const db = await getDb();
  const placeholders = ids.map(() => '?').join(',');
  const rows = await db.getAllAsync<Row>(`SELECT * FROM ${entityType} WHERE id IN (${placeholders})`, ...ids);
  for (const row of rows) out.set(keyOf(entityType, String(row.id)), localState(row));
  return out;
}

export type ApplyResult = { written: number; tombstoned: number; conflicts: number };

export async function applyRemoteChanges(changes: RemoteChange[]): Promise<ApplyResult> {
  const db = await getDb();
  const result: ApplyResult = { written: 0, tombstoned: 0, conflicts: 0 };
  const byTable = new Map<string, RemoteChange[]>();
  for (const change of changes) {
    if (!USER_TABLES.includes(change.entityType as never)) continue;
    const list = byTable.get(change.entityType) ?? [];
    list.push(change);
    byTable.set(change.entityType, list);
  }

  for (const [table, list] of byTable) {
    const local = await loadLocalStates(table, list.map((c) => c.entityId));
    const plan = planApply({ local, changes: list });

    await db.withTransactionAsync(async () => {
      for (const { change, deleted } of plan.write) {
        const payload = change.payload ? (JSON.parse(change.payload) as Row) : {};
        const columns = Object.keys(payload).filter((c) => c !== 'user_id');
        if (!columns.length) continue;
        const values = columns.map((c) => {
          const value = payload[c];
          if (c === 'deleted_at') return deleted ? change.updatedAt : value ?? null;
          if (c === 'rev') return change.rev;
          if (c === 'updated_at') return change.updatedAt;
          return value === undefined ? null : value;
        });
        const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`;
        await db.runAsync(sql, ...(values as never[]));
        if (deleted) result.tombstoned += 1;
        else result.written += 1;
      }
      for (const conflict of plan.conflicts) {
        await db.runAsync(
          `INSERT OR REPLACE INTO sync_conflicts (id, entity_type, entity_id, local_json, remote_json, created_at)
           VALUES (?,?,?,?,?,?)`,
          `cf_${conflict.change.entityType}_${conflict.change.entityId}`,
          conflict.change.entityType,
          conflict.change.entityId,
          JSON.stringify(conflict.local),
          conflict.change.payload,
          new Date().toISOString(),
        );
        result.conflicts += 1;
      }
    });
  }

  return result;
}

export type StoredConflict = {
  id: string;
  entityType: string;
  entityId: string;
  local: LocalState;
  remote: RemoteChange;
};

export async function listConflicts(): Promise<StoredConflict[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM sync_conflicts ORDER BY created_at DESC LIMIT 100');
  return rows.map((r) => {
    const remote = (r.remote_json ? JSON.parse(String(r.remote_json)) : {}) as Row;
    return {
      id: String(r.id),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      local: (r.local_json ? JSON.parse(String(r.local_json)) : { rev: 0, updatedAt: null, deletedAt: null }) as LocalState,
      remote: {
        entityType: String(r.entity_type),
        entityId: String(r.entity_id),
        op: remote.deleted_at ? 'delete' : 'upsert',
        payload: r.remote_json == null ? null : String(r.remote_json),
        updatedAt: String(remote.updated_at ?? ''),
        rev: Number(remote.rev ?? 0),
      },
    };
  });
}

/** Drops a conflict without touching either side (the user kept what is on the device). */
export async function dismissConflict(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM sync_conflicts WHERE id = ?', id);
}

/** Takes the cloud row for a conflict: the remote version is written, then the row is cleared. */
export async function takeRemoteConflict(conflict: StoredConflict): Promise<void> {
  await applyRemoteChanges([{ ...conflict.remote, op: 'upsert' }]);
  await dismissConflict(conflict.id);
}
