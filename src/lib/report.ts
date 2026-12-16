import type { Activity, Category, DailyRecord, PrayerKey, PrayerRecord, Settings } from '../types';
import { PRAYER_KEYS, type PrayerSchedule } from './prayer';
import { fastingKind } from './fasting';
import { isScheduledOn } from './habits';
import { isOfferedNow, type RamadanClock } from './sunnah';

export type DayItem = {
  key: string;
  category: Category;
  titleAr: string;
  titleEn: string;
  done: number;
  target: number;
  percent: number;
  activityId?: string;
  kind: 'prayer' | 'activity';
};

function weekdayMatches(days: string | null, weekday: number): boolean {
  if (!days) return false;
  return days.split(',').map((d) => Number(d.trim())).includes(weekday);
}

/**
 * Whether an activity is scheduled on this date. The habit engine owns the
 * richer schedule (Stage 4 §2.3): start/end dates, paused habits, month days,
 * one-time activities and per-period targets all pass through it. Fasting
 * activities keep their own rule, since they follow the Hijri calendar.
 */
export function activityDue(a: Activity, date: Date, hijriOffset = 0, clock: RamadanClock = {}): boolean {
  if (!a.enabled || a.archived) return false;
  // Ramadan-only worship is due on Ramadan's nights and at no other time.
  if (!isOfferedNow(a, date, { ...clock, hijriOffset })) return false;
  if (a.category === 'fasting') return fastingKind(date, hijriOffset) !== 'none';
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (a.scheduleConfig || a.startDate || a.endDate || a.paused) return isScheduledOn(a, key);
  if (a.frequency === 'weekly') return date.getDay() === 5; // weekly habits fall on Friday by default
  if (a.frequency === 'days') return weekdayMatches(a.days, date.getDay());
  return true;
}

export function prayersDue(dateKey: string, times: PrayerSchedule, now: Date, todayKey: string): PrayerKey[] {
  if (dateKey < todayKey) return PRAYER_KEYS;
  if (dateKey > todayKey) return [];
  return PRAYER_KEYS.filter((k) => times[k].getTime() <= now.getTime());
}

export type FrozenActivity = {
  activityId: string;
  key: string | null;
  category: string;
  titleAr: string;
  titleEn: string;
  target: number;
};

export function buildDayItems(params: {
  date: Date;
  dateKey: string;
  todayKey: string;
  now: Date;
  activities: Activity[];
  /** Frozen due-activities for this day; when present it wins over current config. */
  snapshot?: FrozenActivity[];
  records: Record<string, DailyRecord>;
  prayers: Partial<Record<PrayerKey, PrayerRecord>>;
  times: PrayerSchedule;
  settings: Settings;
}): DayItem[] {
  const { date, activities, snapshot, records, prayers, settings } = params;
  const items: DayItem[] = [];

  // Every day schedules five obligatory prayers. Prayers whose time has not come
  // yet stay "not recorded" (never "missed"), but they still count in the day's
  // denominator so a single fajr never reads as 100%.
  const prayed = PRAYER_KEYS.filter((k) => {
    const st = prayers[k]?.status;
    return st === 'ontime' || st === 'late';
  }).length;
  items.push({
    key: 'prayers',
    category: 'prayer',
    titleAr: 'الصلوات الخمس',
    titleEn: 'Five prayers',
    done: prayed,
    target: PRAYER_KEYS.length,
    percent: Math.round((prayed / PRAYER_KEYS.length) * 100),
    kind: 'prayer',
  });

  if (snapshot && snapshot.length) {
    for (const s of snapshot) {
      const rec = records[s.activityId];
      const done = Math.min(rec?.value ?? 0, s.target);
      items.push({
        key: s.key ?? s.activityId,
        category: s.category as Category,
        titleAr: s.titleAr,
        titleEn: s.titleEn,
        done,
        target: s.target,
        percent: s.target ? Math.round((done / s.target) * 100) : 0,
        activityId: s.activityId,
        kind: 'activity',
      });
    }
    return items;
  }

  for (const a of activities) {
    const rec = records[a.id];
    // An archived activity no longer counts as scheduled, but a day it was actually
    // recorded on must keep showing it: history outlives the activity's settings.
    const recorded = Boolean(rec && rec.value > 0);
    if (!activityDue(a, date, settings.hijriOffset) && !recorded) continue;
    const done = Math.min(rec?.value ?? 0, a.target);
    items.push({
      key: a.key ?? a.id,
      category: a.category,
      titleAr: a.titleAr,
      titleEn: a.titleEn,
      done,
      target: a.target,
      percent: a.target ? Math.round((done / a.target) * 100) : 0,
      activityId: a.id,
      kind: 'activity',
    });
  }
  return items;
}

/**
 * Each activity counts equally, so a 100-count dhikr never drowns out a single
 * boolean habit. Partial progress inside an activity still earns partial credit.
 */
export function dayPercent(items: DayItem[]): number {
  if (!items.length) return 0;
  // The obligatory worship sets the day's commitment. Optional worship (sunnah,
  // adhkar, quran, dhikr, habits) is reported next to it and never dilutes it.
  const required = items.filter((i) => i.category === 'prayer');
  const pool = required.length ? required : items;
  const sum = pool.reduce((s, i) => s + (i.target > 0 ? Math.min(1, i.done / i.target) : 1), 0);
  return Math.round((sum / pool.length) * 100);
}

/** Progress of the optional activities on the same day, shown beside the obligatory figure. */
export function optionalPercent(items: DayItem[]): number {
  const optional = items.filter((i) => i.category !== 'prayer');
  if (!optional.length) return 0;
  const sum = optional.reduce((s, i) => s + (i.target > 0 ? Math.min(1, i.done / i.target) : 1), 0);
  return Math.round((sum / optional.length) * 100);
}

export function completedCount(items: DayItem[]): { completed: number; total: number } {
  return {
    completed: items.filter((i) => i.target > 0 && i.done >= i.target).length,
    total: items.length,
  };
}

export function categoryBreakdown(items: DayItem[]): { category: Category; done: number; target: number; percent: number }[] {
  const map = new Map<Category, { done: number; target: number }>();
  for (const i of items) {
    const acc = map.get(i.category) ?? { done: 0, target: 0 };
    acc.done += Math.min(i.done, i.target);
    acc.target += i.target;
    map.set(i.category, acc);
  }
  return [...map.entries()].map(([category, v]) => ({
    category,
    done: v.done,
    target: v.target,
    percent: v.target ? Math.round((v.done / v.target) * 100) : 0,
  }));
}

export function bestAndWeakest(items: DayItem[]): { best?: DayItem; weakest?: DayItem } {
  const scored = items.filter((i) => i.target > 0);
  if (!scored.length) return {};
  const sorted = [...scored].sort((a, b) => b.percent - a.percent);
  return { best: sorted[0], weakest: sorted[sorted.length - 1] };
}

/** Streak of consecutive days at or above the threshold, counted back from today. */
export function currentStreak(percents: Record<string, number>, todayKey: string, threshold = 60, maxDays = 400): number {
  let streak = 0;
  const base = new Date(`${todayKey}T12:00:00`);
  for (let i = 0; i < maxDays; i += 1) {
    const d = new Date(base);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const p = percents[key] ?? 0;
    if (p >= threshold) streak += 1;
    else if (i === 0) continue; // today is still in progress
    else break;
  }
  return streak;
}

export function longestStreak(percents: Record<string, number>, threshold = 60): number {
  const keys = Object.keys(percents).sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of keys) {
    const d = new Date(`${k}T12:00:00`);
    const ok = (percents[k] ?? 0) >= threshold;
    if (ok) {
      const gap = prev ? Math.round((d.getTime() - prev.getTime()) / 86400000) : 1;
      run = gap === 1 ? run + 1 : 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
    prev = d;
  }
  return best;
}

export function prayerStats(records: PrayerRecord[]): { ontime: number; late: number; missed: number; none: number; total: number; onTimePercent: number } {
  const counts = { ontime: 0, late: 0, missed: 0, none: 0 };
  for (const r of records) {
    if (r.status === 'ontime') counts.ontime += 1;
    else if (r.status === 'late') counts.late += 1;
    else if (r.status === 'missed') counts.missed += 1;
    else counts.none += 1;
  }
  const recorded = counts.ontime + counts.late + counts.missed;
  return {
    ...counts,
    total: records.length,
    onTimePercent: recorded ? Math.round((counts.ontime / recorded) * 100) : 0,
  };
}
