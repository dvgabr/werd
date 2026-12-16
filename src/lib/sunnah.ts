import type { Activity, DailyRecord } from '../types';
import { completionPercent } from './habits';
import { fromHijri, toHijri } from './hijri';
import { scheduleFor, type PrayerConfig } from './prayer';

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

/** The settings the Ramadan nights are read from: the same prayer settings the rest of the app uses. */
export type RamadanClock = Partial<PrayerConfig> & { hijriOffset?: number };

/** A place is usable when it has real coordinates; 0,0 is the default, not a place. */
function hasPlace(cfg: RamadanClock): boolean {
  const { lat, lon } = cfg;
  return Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0);
}

/**
 * Maghrib or fajr on a local day, from the app's own prayer calculation. Without a
 * location there is nothing to calculate from, so the night falls back to 6pm–5am:
 * the gate still works, it is just not to the minute.
 */
function prayerTimeOn(date: Date, cfg: RamadanClock, which: 'maghrib' | 'fajr'): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  if (hasPlace(cfg)) {
    const times = scheduleFor(day, {
      lat: cfg.lat as number,
      lon: cfg.lon as number,
      method: cfg.method ?? 'egyptian',
      madhab: cfg.madhab ?? 'shafi',
      highLat: cfg.highLat ?? 'none',
    });
    return times[which];
  }
  const fallback = new Date(day);
  fallback.setHours(which === 'maghrib' ? 18 : 5, 0, 0, 0);
  return fallback;
}

/**
 * The nights of one Ramadan: from the maghrib that opens the 1st of Ramadan (the
 * evening of the last day of Sha'ban) to the fajr that ends the last night (the
 * fajr of the last day of Ramadan). The night before Eid is not one of them.
 */
export function tarawihWindow(hijriYear: number, cfg: RamadanClock = {}): { start: Date; end: Date } | null {
  const firstDay = fromHijri({ year: hijriYear, month: RAMADAN, day: 1 });
  const eid = fromHijri({ year: hijriYear, month: RAMADAN + 1, day: 1 });
  if (!firstDay || !eid) return null;
  const eveningBefore = new Date(firstDay);
  eveningBefore.setDate(eveningBefore.getDate() - 1);
  const lastDay = new Date(eid);
  lastDay.setDate(lastDay.getDate() - 1);
  return { start: prayerTimeOn(eveningBefore, cfg, 'maghrib'), end: prayerTimeOn(lastDay, cfg, 'fajr') };
}

/**
 * Whether this moment is one of Ramadan's nights, so Tarawih is offered now. The
 * year is taken from the app's own Hijri calendar plus the user's offset, and the
 * neighbours are checked too: on the evening that opens Ramadan the Hijri date has
 * not rolled over yet.
 */
export function isTarawihTime(now: Date, cfg: RamadanClock = {}): boolean {
  const offset = cfg.hijriOffset ?? 0;
  const year = toHijri(now, offset).year;
  let window: { start: Date; end: Date } | null = null;
  for (const y of [year - 1, year, year + 1]) {
    const w = tarawihWindow(y, cfg);
    if (!w) continue;
    window = window ?? w;
    if (now >= w.start && now < w.end) return true;
  }
  // A year the bundled table does not reach: the month itself is still known.
  if (!window) return toHijri(now, offset).month === RAMADAN;
  return false;
}

/** Whether this activity is offered at this moment: everything, except Tarawih outside Ramadan's nights. */
export function isOfferedNow(activity: Pick<Activity, 'key'>, now: Date, cfg: RamadanClock = {}): boolean {
  if (!isRamadanOnly(activity)) return true;
  return isTarawihTime(now, cfg);
}

/** The voluntary prayers to offer at this moment. */
export function sunnahForToday<T extends Pick<Activity, 'key'>>(activities: T[], now: Date, cfg: RamadanClock = {}): T[] {
  return activities.filter((a) => isOfferedNow(a, now, cfg));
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
