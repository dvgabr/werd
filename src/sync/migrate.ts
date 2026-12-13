/**
 * Guest → account migration (Stage 6 §2, account linking).
 *
 * The order matters and is enforced by the caller: a safety backup first, then
 * these operations, then a count check, and only then the `migrated_at` mark.
 * The operations are plain upserts keyed by the row's own id, so running the
 * migration twice cannot duplicate anything.
 */
import { USER_TABLES } from '../db/tables';
import { entityIdOf, isDeviceSetting } from './entities';
import type { SyncOp } from './types';

export type Row = Record<string, unknown>;

export function migrationOps(args: { tables: Record<string, Row[]>; now: string; batchPrefix?: string }): SyncOp[] {
  const prefix = args.batchPrefix ?? 'mig';
  const ops: SyncOp[] = [];
  for (const table of USER_TABLES) {
    const rows = args.tables[table] ?? [];
    for (const row of rows) {
      const id = entityIdOf(table, row);
      if (!id || (table === 'settings' && isDeviceSetting(id))) continue;
      ops.push({
        id: `${prefix}:${table}:${id}`,
        entityType: table,
        entityId: id,
        op: row.deleted_at ? 'delete' : 'upsert',
        payload: JSON.stringify(row),
        createdAt: args.now,
        retryCount: 0,
        status: 'pending',
        lastError: null,
      });
    }
  }
  return ops;
}

export type CountCheck = { ok: boolean; missing: { table: string; expected: number; actual: number }[] };

/**
 * A migration only counts as done when every table arrived whole. A table that
 * lost rows keeps the account in "not migrated" state instead of being marked
 * complete with data missing.
 */
export function verifyCounts(expected: Record<string, number>, actual: Record<string, number>): CountCheck {
  const missing: CountCheck['missing'] = [];
  for (const [table, n] of Object.entries(expected)) {
    const got = actual[table] ?? 0;
    if (got < n) missing.push({ table, expected: n, actual: got });
  }
  return { ok: missing.length === 0, missing };
}
