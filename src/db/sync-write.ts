import { DEVICE_SETTINGS, syncColumns, syncKeys } from '../sync/entities';
import { USER_TABLES, type UserTable } from './tables';

function captureSql(table: UserTable, kind: 'INSERT' | 'UPDATE' | 'DELETE'): string {
  const key = syncKeys(table);
  const source = kind === 'DELETE' ? 'OLD' : 'NEW';
  const identity = key.length === 1 ? `${source}.${key[0]}` : `json_array(${key.map((column) => `${source}.${column}`).join(', ')})`;
  const where = key.map((column) => `${column} = ${source}.${column}`).join(' AND ');
  const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
  const rev = kind === 'INSERT' ? 'max(NEW.rev, 0) + 1' : 'OLD.rev + 1';
  const columns = syncColumns(table);
  const payload = `json_object(${columns.map((column) => `'${column}', ${kind === 'DELETE' ? (column === 'deleted_at' || column === 'updated_at' ? now : column === 'rev' ? rev : `OLD.${column}`) : column}`).join(', ')})`;
  const dataColumns = columns.filter((column) => !['rev', 'updated_at', 'deleted_at'].includes(column));
  const event = kind === 'UPDATE' ? `UPDATE OF ${dataColumns.join(', ')}` : kind;
  const scope = table === 'settings' ? ` AND ${source}.key NOT IN (${DEVICE_SETTINGS.map((setting) => `'${setting}'`).join(', ')})` : '';
  const stamp = kind === 'DELETE' ? '' : `UPDATE ${table} SET updated_at = ${now}, rev = ${rev}, deleted_at = NULL WHERE ${where};`;
  // Queue every write in the same transaction as the row. Only local writes
  // reach these triggers; pull, backup restore and erase close the capture gate.
  return `CREATE TRIGGER IF NOT EXISTS capture_${table}_${kind.toLowerCase()} AFTER ${event} ON ${table}
    WHEN NOT EXISTS (SELECT 1 FROM sync_capture_guard)${scope}
    BEGIN
      ${stamp}
      INSERT INTO sync_ops (id, entity_type, entity_id, op, payload, created_at, payload_format)
      SELECT 'local:' || lower(hex(randomblob(16))), '${table}', ${identity}, '${kind === 'DELETE' ? 'delete' : 'upsert'}', ${payload}, ${now}, 1
      ${kind === 'DELETE' ? '' : `FROM ${table} WHERE ${where}`};
    END;`;
}

export const captureMigrations = USER_TABLES.flatMap((table) =>
  (['INSERT', 'UPDATE', 'DELETE'] as const).map((kind) => captureSql(table, kind)),
);

export const suspendCapture = 'INSERT INTO sync_capture_guard (id) VALUES (1)';
export const resumeCapture = 'DELETE FROM sync_capture_guard WHERE id = 1';

/** SQLite's shared connection allows async work to enter an open transaction.
 * Serialize repository mutations with the short restore/apply/reset transactions. */
let tail: Promise<unknown> = Promise.resolve();
export function serializeLocalWrite<T>(fn: () => Promise<T>): Promise<T> {
  const result = tail.then(fn);
  tail = result.catch(() => {});
  return result;
}

export const restoreSyncCleanup = ['sync_ops', 'sync_conflicts', 'sync_row_version', 'sync_pull_state'].map((table) => `DELETE FROM ${table}`);
