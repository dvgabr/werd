import { getDb } from '../db';
import { serializeLocalWrite } from '../db/sync-write';
import { saveSettingsPatch } from '../db/repositories';
import { acceptVersion, markFailed, pendingOps, pruneSent } from '../db/sync-ops';
import { applyRemoteChanges, recordPushConflict } from '../db/sync-apply';
import { CloudError, type CloudProvider, type PullCursors } from './types';
import { pushWithVersion } from './write-cycle';
import { serializeSync } from './exclusive';

export type SyncOutcome = {
  pushed: number; rejected: number; pulled: number;
  written: number; tombstoned: number; conflicts: number; at: string;
};

export function syncOnce(provider: CloudProvider, opts: { limit?: number } = {}): Promise<SyncOutcome> {
  return serializeSync(() => pass(provider, opts.limit));
}

async function pass(provider: CloudProvider, limit?: number): Promise<SyncOutcome> {
  const account = await provider.auth.currentSession();
  if (!account) throw new CloudError('NO_SESSION');
  const at = new Date().toISOString();
  const outcome: SyncOutcome = { pushed: 0, rejected: 0, pulled: 0, written: 0, tombstoned: 0, conflicts: 0, at };
  const db = await getDb();
  // The local database and outbox are shared by the app, not partitioned by login.
  // Do not send one account's local data to another account after a sign-in switch.
  const owner = await db.getFirstAsync<{ user_id: string }>('SELECT user_id FROM sync_owner WHERE id=1');
  if (owner && owner.user_id !== account.userId) throw new CloudError('ACCOUNT_MISMATCH');
  await serializeLocalWrite(() => db.runAsync('INSERT OR IGNORE INTO sync_owner (id,user_id) VALUES(1,?)', account.userId));
  const row = await db.getFirstAsync<{ cursors: string }>('SELECT cursors FROM sync_pull_state WHERE user_id=?', account.userId);
  // Upgrade any pre-v10 queue payloads before comparing them against a pull.
  await pendingOps(true);
  let cursors: PullCursors = row ? JSON.parse(row.cursors) : {};
  // Only checkpoint a page after SQLite applied it. A failed table throws and
  // leaves the previous checkpoint intact instead of silently skipping data.
  for (;;) {
    if ((await provider.auth.currentSession())?.userId !== account.userId) throw new CloudError('NO_SESSION');
    const page = await provider.store.pull(cursors, limit);
    if ((await provider.auth.currentSession())?.userId !== account.userId) throw new CloudError('NO_SESSION');
    const applied = await applyRemoteChanges(page.changes);
    outcome.pulled += page.changes.length;
    outcome.written += applied.written;
    outcome.tombstoned += applied.tombstoned;
    outcome.conflicts += applied.conflicts;
    cursors = page.cursors;
    await serializeLocalWrite(() => db.runAsync(`INSERT INTO sync_pull_state (user_id,cursors) VALUES (?,?)
      ON CONFLICT(user_id) DO UPDATE SET cursors=excluded.cursors`, account.userId, JSON.stringify(cursors)));
    if (!page.hasMore) break;
  }
  for (const op of await pendingOps()) {
    const result = await pushWithVersion({ push: async (ops) => {
      if ((await provider.auth.currentSession())?.userId !== account.userId) throw new CloudError('NO_SESSION');
      return provider.store.push(ops);
    } }, op);
    if (result.kind === 'accepted') {
      await acceptVersion(op, result.version, result.written);
      outcome.pushed += 1;
    } else if (result.kind === 'remote') {
      // Recheck against the live SQLite row: an edit may have landed during HTTP.
      const applied = await applyRemoteChanges([result.current]);
      outcome.written += applied.written;
      outcome.tombstoned += applied.tombstoned;
      outcome.conflicts += applied.conflicts;
    } else if (result.kind === 'conflict') {
      await recordPushConflict(op, result.current);
      outcome.conflicts += 1;
    } else if (result.kind === 'rejected') {
      await markFailed([op.id], result.reason);
      outcome.rejected += 1;
    }
  }
  await pruneSent();
  await saveSettingsPatch({ syncLastAt: at, syncLastError: null });
  return outcome;
}
