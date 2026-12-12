import { saveSettingsPatch } from '../db/repositories';
import { markFailed, markSent, pendingOps, pruneSent } from '../db/sync-ops';
import { applyRemoteChanges } from '../db/sync-apply';
import { loadSettingsRow } from '../db/repositories';
import type { CloudProvider } from './types';

/**
 * One sync pass (Stage 6 Phase D): push what is queued, then pull what other
 * devices wrote, apply it, and remember where the pull stopped.
 *
 * The order matters. Pushing first means this device's own work is safe before
 * anything is written over it, and every local change already exists in SQLite,
 * so a sync that fails at any point loses nothing.
 */
export type SyncOutcome = {
  pushed: number;
  rejected: number;
  pulled: number;
  written: number;
  tombstoned: number;
  conflicts: number;
  at: string;
};

export async function syncOnce(provider: CloudProvider, opts: { limit?: number } = {}): Promise<SyncOutcome> {
  const at = new Date().toISOString();
  const outcome: SyncOutcome = { pushed: 0, rejected: 0, pulled: 0, written: 0, tombstoned: 0, conflicts: 0, at };

  const ops = await pendingOps();
  if (ops.length) {
    const result = await provider.store.push(ops);
    if (result.accepted.length) {
      await markSent(result.accepted);
      outcome.pushed = result.accepted.length;
    }
    if (result.rejected.length) {
      await markFailed(result.rejected.map((r) => r.id), result.rejected[0].reason);
      outcome.rejected = result.rejected.length;
    }
    await pruneSent();
  }

  const settings = await loadSettingsRow();
  const cursor = typeof settings.syncCursor === 'string' ? settings.syncCursor : null;
  const pulled = await provider.store.pull(cursor, opts.limit ?? 500);
  outcome.pulled = pulled.changes.length;

  if (pulled.changes.length) {
    const applied = await applyRemoteChanges(pulled.changes);
    outcome.written = applied.written;
    outcome.tombstoned = applied.tombstoned;
    outcome.conflicts = applied.conflicts;
  }

  await saveSettingsPatch({
    syncLastAt: at,
    syncCursor: pulled.cursor ?? cursor,
  });
  return outcome;
}
