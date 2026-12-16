import type { Activity, DailyRecord } from '../types';
import { completionPercent } from './habits';

/**
 * Voluntary prayers (Stage 4 §4). They are tracked through ordinary activities
 * in the `sunnah` category, so their records are the same records the rest of
 * the app uses — and their statistics are computed separately from the five
 * obligatory prayers on purpose: a missed rawatib is not a missed prayer.
 */

export type SunnahGroup = 'rawatib' | 'witr' | 'duha' | 'tahajjud' | 'qiyam' | 'other';

/** The rawatib as commonly described, with the count kept configurable per prayer. */
export const RAWATIB: { id: string; labelAr: string; labelEn: string; rakat: number; noteAr: string; noteEn: string }[] = [
  { id: 'fajr', labelAr: 'قبل الفجر', labelEn: 'Before Fajr', rakat: 2, noteAr: 'ركعتان قبل الفريضة', noteEn: 'Two rak‘ahs before the obligatory prayer' },
  { id: 'dhuhr_before', labelAr: 'قبل الظهر', labelEn: 'Before Dhuhr', rakat: 4, noteAr: 'أربع ركعات قبل الفريضة (أو ركعتان)', noteEn: 'Four before the obligatory prayer (or two)' },
  { id: 'dhuhr_after', labelAr: 'بعد الظهر', labelEn: 'After Dhuhr', rakat: 2, noteAr: 'ركعتان بعد الفريضة', noteEn: 'Two after the obligatory prayer' },
  { id: 'maghrib_after', labelAr: 'بعد المغرب', labelEn: 'After Maghrib', rakat: 2, noteAr: 'ركعتان بعد الفريضة', noteEn: 'Two after the obligatory prayer' },
  { id: 'isha_after', labelAr: 'بعد العشاء', labelEn: 'After Isha', rakat: 2, noteAr: 'ركعتان بعد الفريضة', noteEn: 'Two after the obligatory prayer' },
];

export function sunnahGroupOf(activity: Pick<Activity, 'key' | 'category'>): SunnahGroup {
  if (activity.category !== 'sunnah') return 'other';
  const key = activity.key ?? '';
  if (key.includes('rawatib')) return 'rawatib';
  if (key.includes('witr')) return 'witr';
  if (key.includes('duha')) return 'duha';
  if (key.includes('tahajjud')) return 'tahajjud';
  // Tarawih is the qiyam of Ramadan, so it counts with the night prayer.
  if (key.includes('qiyam') || key.includes('tarawih')) return 'qiyam';
  return 'other';
}

/** The Ramadan month number in the Hijri calendar. */
export const RAMADAN = 9;

/**
 * Tarawih is the only voluntary prayer tied to a month: it is prayed in Ramadan
 * and not outside it. The activity stays in the database all year so its records
 * survive, and this decides whether it is offered today.
 */
export function isRamadanOnly(activity: Pick<Activity, 'key'>): boolean {
  return (activity.key ?? '').includes('tarawih');
}

/**
 * The voluntary prayers to offer in a given Hijri month: everything, except the
 * Ramadan-only ones outside Ramadan.
 */
export function sunnahForMonth<T extends Pick<Activity, 'key'>>(activities: T[], hijriMonth: number): T[] {
  if (hijriMonth === RAMADAN) return activities;
  return activities.filter((a) => !isRamadanOnly(a));
}

export type SunnahSummary = {
  /** Completed voluntary prayers in the range, per group. */
  byGroup: { group: SunnahGroup; done: number; scheduled: number }[];
  total: number;
  /** Days in the range with at least one voluntary prayer recorded. */
  days: number;
  /** Share of the range's days that carry a voluntary prayer. */
  consistency: number;
};

/**
 * Voluntary prayer statistics for a range of days. Deliberately independent of
 * the obligatory prayer records: nothing here reads prayer_records.
 */
export function sunnahSummary(args: {
  activities: Activity[];
  /** Records for the range, each carrying its own date. */
  records: DailyRecord[];
  keys: string[];
}): SunnahSummary {
  const { activities, records, keys } = args;
  const byDate = new Map<string, DailyRecord>();
  for (const r of records) byDate.set(`${r.date}:${r.activityId}`, r);
  const sunnah = activities.filter((a) => a.category === 'sunnah' && !a.archived);
  const groups: SunnahGroup[] = ['rawatib', 'witr', 'duha', 'tahajjud', 'qiyam', 'other'];
  const byGroup = groups.map((group) => ({ group, done: 0, scheduled: 0 }));
  let total = 0;
  const daysWith = new Set<string>();

  for (const key of keys) {
    for (const activity of sunnah) {
      const group = sunnahGroupOf(activity);
      const bucket = byGroup.find((b) => b.group === group);
      if (!bucket) continue;
      bucket.scheduled += 1;
      const percent = completionPercent(activity, byDate.get(`${key}:${activity.id}`));
      if (percent >= 100) {
        bucket.done += 1;
        total += 1;
        daysWith.add(key);
      }
    }
  }

  return {
    byGroup,
    total,
    days: daysWith.size,
    consistency: keys.length ? Math.round((daysWith.size / keys.length) * 100) : 0,
  };
}
