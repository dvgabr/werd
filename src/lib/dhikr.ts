import type { DhikrSession } from '../types';

/** Counters never go negative and never invent progress beyond the target. */
export function clampCount(count: number, target: number): number {
  if (!Number.isFinite(count)) return 0;
  const clean = Math.max(0, Math.round(count));
  return target > 0 ? Math.min(clean, Math.max(target, clean)) : clean;
}

/**
 * The session row for one dhikr. `completedAt` follows the count: it is stamped
 * when the count reaches the target and cleared if the user lowers it again, so
 * the row and the group counter (which also reads the count) never disagree.
 */
export function nextDhikrSession(args: {
  existing: DhikrSession | undefined;
  id: string;
  dhikrId: string;
  date: string;
  count: number;
  target: number;
  nowIso: string;
}): DhikrSession {
  const { existing, id, dhikrId, date, count, target, nowIso } = args;
  const clean = clampCount(count, target);
  const reached = target > 0 && clean >= target;
  return {
    id: existing?.id ?? id,
    dhikrId,
    date,
    count: clean,
    target,
    completedAt: reached ? existing?.completedAt ?? nowIso : null,
  };
}

/** How many items of a group are finished, which is what the group activity shows. */
export function groupCompleted(ids: Set<string>, sessions: Record<string, DhikrSession>): number {
  return Object.values(sessions).filter((s) => ids.has(s.dhikrId) && s.target > 0 && s.count >= s.target).length;
}

/** Activity targets are whole positive numbers: a zero target would divide by zero. */
export function normalizeTarget(target: number): number {
  if (!Number.isFinite(target)) return 1;
  return Math.max(1, Math.round(target));
}
