import { ADHKAR_GROUPS, adhkarByGroup } from '../../data/content';
import { addDaysKey } from '../habits';
import type { AnalyticsRows } from './engine';
import type { PeriodRange } from './types';

export type AdhkarGroupStat = {
  key: string;
  labelKey: string;
  total: number;
  completedDays: number;
  percent: number;
  repetitions: number;
};

/**
 * A collection is complete on a day only when every one of its entries was
 * finished. Merely opening the screen writes no session and counts for nothing.
 */
export function adhkarGroupStats(rows: AnalyticsRows, range: PeriodRange, todayKey: string) {
  const days: string[] = [];
  const last = range.toKey < todayKey ? range.toKey : todayKey;
  let cursor = range.fromKey;
  let guard = 0;
  while (cursor <= last && guard < 4000) {
    days.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  const byDay = new Map<string, Map<string, { count: number; target: number; completedAt: string | null }>>();
  for (const session of rows.dhikr) {
    const bucket = byDay.get(session.date) ?? new Map();
    bucket.set(session.dhikrId, { count: session.count, target: session.target, completedAt: session.completedAt ?? null });
    byDay.set(session.date, bucket);
  }
  const groups: AdhkarGroupStat[] = ADHKAR_GROUPS.map((group) => {
    const items = adhkarByGroup(group.key);
    let completedDays = 0;
    let repetitions = 0;
    for (const day of days) {
      const bucket = byDay.get(day);
      if (!bucket) continue;
      let done = 0;
      for (const item of items) {
        const session = bucket.get(item.id);
        if (!session) continue;
        repetitions += session.count;
        if (session.completedAt || (session.target > 0 && session.count >= session.target)) done += 1;
      }
      if (items.length && done >= items.length) completedDays += 1;
    }
    return {
      key: group.key,
      labelKey: group.labelKey,
      total: items.length,
      completedDays,
      percent: days.length ? Math.round((completedDays / days.length) * 100) : 0,
      repetitions,
    };
  });
  return { groups, repetitions: groups.reduce((sum, g) => sum + g.repetitions, 0), days: days.length };
}
