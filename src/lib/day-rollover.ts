/**
 * What has to happen when the app is looked at again (Stage 6 Phase A).
 *
 * Pure on purpose: the rule ("a new day reloads the records and re-plans the
 * reminders; a stale plan is refreshed at most every few hours") is tested
 * without a device, and the store only carries it out.
 */
export const RESCHEDULE_MAX_AGE_MS = 6 * 3600000;

export type RolloverDecision = { reload: boolean; reschedule: boolean };

export function rolloverDecision(args: {
  /** The day the store is currently showing. */
  date: string;
  /** The day it is now, in local time. */
  todayKey: string;
  /** When reminders were last planned, ISO, or null if never. */
  lastRun: string | null;
  now: number;
  maxAgeMs?: number;
}): RolloverDecision {
  const maxAge = args.maxAgeMs ?? RESCHEDULE_MAX_AGE_MS;
  const reload = args.date !== args.todayKey;
  const last = args.lastRun ? Date.parse(args.lastRun) : NaN;
  const stale = !Number.isFinite(last) || args.now - last > maxAge;
  return { reload, reschedule: reload || stale };
}
