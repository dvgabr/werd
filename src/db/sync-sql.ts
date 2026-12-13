import type { UserTable } from './tables';
import { entityKeyValues, pickSyncRow, syncKeys } from '../sync/entities';
import type { RemoteChange } from '../sync/types';

export function entityPredicate(table: UserTable, id: string) {
  return { sql: syncKeys(table).map((key) => `${key} = ?`).join(' AND '), params: entityKeyValues(table, id) };
}

export function remoteWrite(table: UserTable, change: RemoteChange) {
  const keys = syncKeys(table);
  const row = pickSyncRow(table, JSON.parse(change.payload ?? '{}'));
  const identity = entityKeyValues(table, change.entityId);
  keys.forEach((key, index) => { row[key] = identity[index]; });
  row.rev = change.rev;
  row.updated_at = change.updatedAt;
  row.deleted_at = change.op === 'delete' ? row.deleted_at ?? change.updatedAt : null;
  const columns = Object.keys(row);
  const updates = columns.filter((column) => !keys.includes(column));
  return {
    sql: `INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})
          ON CONFLICT (${keys.join(',')}) DO UPDATE SET ${updates.map((column) => `${column} = excluded.${column}`).join(',')}`,
    params: columns.map((column) => row[column] ?? null),
  };
}
