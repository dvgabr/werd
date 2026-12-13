import type { DhikrSession } from '../types';

/** Only nonzero sessions from the chosen day and visible scope are reset. */
export function counterResetPlan(date: string, ids: Iterable<string>, sessions: Record<string, DhikrSession>): DhikrSession[] {
  return [...new Set(ids)].flatMap((id) => {
    const session = sessions[id];
    return session?.date === date && session.count > 0 ? [session] : [];
  });
}

export async function resetDisplayedCounters(
  date: string, plan: DhikrSession[], activeDate: () => string,
  zero: (row: DhikrSession) => Promise<void>, readDate: (date: string) => Promise<DhikrSession[]>,
): Promise<boolean> {
  if (!plan.length) return false;
  for (const row of plan) {
    if (activeDate() !== date || row.date !== date) return false;
    await zero(row);
  }
  const stored = new Map((await readDate(date)).map((row) => [row.dhikrId, row.count]));
  return activeDate() === date && plan.every(({ dhikrId }) => stored.get(dhikrId) === 0);
}
