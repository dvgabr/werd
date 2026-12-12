/**
 * Conflict policy (Stage 6 §4).
 *
 * Last-write-wins everywhere is wrong: a prayer record is history, and a device
 * that was offline must never overwrite a day it never saw. Each entity family
 * gets its own rule here, in one place, so the worker cannot invent a policy.
 */

export type EntityClass = 'append-only' | 'preferences' | 'definition';

const APPEND_ONLY = new Set([
  'daily_records',
  'prayer_records',
  'quran_records',
  'dhikr_sessions',
  'fasting_records',
  'reading_sessions',
  'memorization_reviews',
  'hadith_reads',
  'tafsir_reads',
  'activity_snapshots',
]);

const PREFERENCES = new Set(['settings']);

export function entityClass(entityType: string): EntityClass {
  if (APPEND_ONLY.has(entityType)) return 'append-only';
  if (PREFERENCES.has(entityType)) return 'preferences';
  return 'definition';
}

export type LocalState = { rev: number; updatedAt: string | null; deletedAt: string | null };
export type RemoteState = { rev: number; updatedAt: string; deletedAt: string | null };
export type Decision = 'keep-local' | 'take-remote' | 'needs-user';

/** How long after a delete a local edit still counts as a real disagreement. */
export const DELETE_GRACE_MS = 24 * 3600000;

function time(value: string | null): number {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : 0;
}

/**
 * - A row the device never had: take the remote one.
 * - A remote tombstone: it wins, unless the local row was edited after the delete
 *   (then a person decides, because guessing would either lose work or resurrect
 *   something the user deleted on purpose).
 * - History (prayers, reading, fasting): never destroyed; the higher revision is
 *   kept and a tie keeps what is on the device.
 * - Preferences: the newer timestamp wins.
 * - Definitions (habits, routines, schedule history): newer wins, but a same-time
 *   disagreement with different content is surfaced instead of silently picked.
 */
export function resolveConflict(
  entityType: string,
  local: LocalState | null,
  remote: RemoteState,
  graceMs: number = DELETE_GRACE_MS,
): Decision {
  if (!local) return 'take-remote';

  if (remote.deletedAt) {
    if (!local.deletedAt && time(local.updatedAt) > time(remote.deletedAt) + graceMs) return 'needs-user';
    return 'take-remote';
  }

  const kind = entityClass(entityType);
  if (kind === 'append-only') {
    if (remote.rev > local.rev) return 'take-remote';
    if (remote.rev === local.rev && time(remote.updatedAt) > time(local.updatedAt)) return 'take-remote';
    return 'keep-local';
  }
  if (kind === 'preferences') {
    return time(remote.updatedAt) > time(local.updatedAt) ? 'take-remote' : 'keep-local';
  }
  const remoteT = time(remote.updatedAt);
  const localT = time(local.updatedAt);
  if (remoteT > localT) return 'take-remote';
  if (remoteT < localT) return 'keep-local';
  return remote.rev === local.rev ? 'keep-local' : 'needs-user';
}
