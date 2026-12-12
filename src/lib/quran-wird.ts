import type { QuranRecord, Settings } from '../types';
import { dayKey, diffDays } from './format';
import { khatmaPortionVerses, khatmaSchedule } from './khatma';

export type QuranUnit = 'pages' | 'verses';

export const QURAN_UNIT_LABEL: Record<QuranUnit, { ar: string; en: string }> = {
  pages: { ar: 'صفحة', en: 'pages' },
  verses: { ar: 'آية', en: 'verses' },
};

export function unitLabel(unit: QuranUnit, lang: 'ar' | 'en'): string {
  return QURAN_UNIT_LABEL[unit][lang];
}

/**
 * Older builds offered a minutes unit. The Quran screen now measures the wird in
 * pages or verses only, so a stored minutes value falls back to pages.
 */
export function normaliseQuranUnit(value: unknown): QuranUnit {
  return value === 'verses' ? 'verses' : 'pages';
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** What was read on one day, measured in pages or verses. */
export function wirdValue(records: QuranRecord[], date: string, unit: QuranUnit): number {
  const today = records.filter((r) => r.date === date);
  if (unit === 'verses') return today.reduce((sum, r) => sum + Math.max(1, r.ayahEnd - r.ayahStart + 1), 0);
  return round1(today.reduce((sum, r) => sum + r.pages, 0));
}

export function wirdGoal(settings: Settings): number {
  return Math.max(1, settings.quranGoal);
}

/** The most recent day a reading was logged, or null when nothing is logged yet. */
export function lastReadingDate(records: QuranRecord[]): string | null {
  let last: string | null = null;
  for (const r of records) if (last === null || r.date > last) last = r.date;
  return last;
}

export type WirdState = 'upcoming' | 'active' | 'late' | 'done' | 'complete';

/**
 * The portion the screen should be reading right now.
 *
 * `done`/`target` are always in the unit the user picked. When a khatma is
 * active the focus is the next unfinished portion after the last completed
 * session, not the calendar's day: missing days stay in front of the reader
 * instead of silently moving the target forward. `delayDays` is how many days
 * that portion has been waiting.
 */
export type WirdFocus = {
  source: 'khatma' | 'goal';
  /** Day the focused portion belongs to. */
  date: string;
  /** 1-based khatma day, or null for the plain daily goal. */
  day: number | null;
  days: number | null;
  unit: QuranUnit;
  target: number;
  done: number;
  percent: number;
  /** The portion measured in both units (equal to the target for the plain goal). */
  pages: number;
  verses: number;
  delayDays: number;
  state: WirdState;
  juz: number | null;
  fromPage: number | null;
  toPage: number | null;
};

export function activeWird(records: QuranRecord[], settings: Settings, today = dayKey(new Date())): WirdFocus {
  const unit = normaliseQuranUnit(settings.quranUnit);
  const plan = settings.khatma;

  if (!plan) {
    const target = wirdGoal(settings);
    const done = wirdValue(records, today, unit);
    const last = lastReadingDate(records);
    const delayDays = last && last < today ? diffDays(today, last) : 0;
    return {
      source: 'goal',
      date: today,
      day: null,
      days: null,
      unit,
      target,
      done,
      percent: target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0,
      pages: unit === 'pages' ? target : 0,
      verses: unit === 'verses' ? target : 0,
      delayDays,
      state: done >= target ? 'done' : 'active',
      juz: null,
      fromPage: null,
      toPage: null,
    };
  }

  const schedule = khatmaSchedule(plan);
  const doneDays = new Set(plan.completed);
  // Only days that have arrived count: a future start stays on day one.
  const arrived = schedule.filter((d) => d.date <= today);
  const pending = arrived.find((d) => !doneDays.has(d.day));
  const portion = pending ?? arrived[arrived.length - 1] ?? schedule[0];
  const complete = doneDays.has(portion.day);
  const pages = portion.pages;
  const verses = khatmaPortionVerses(portion);
  const onDay = records.filter((r) => r.date === portion.date);
  const donePages = complete ? pages : round1(onDay.reduce((sum, r) => sum + r.pages, 0));
  const doneVerses = complete ? verses : onDay.reduce((sum, r) => sum + Math.max(1, r.ayahEnd - r.ayahStart + 1), 0);
  const target = unit === 'pages' ? pages : verses;
  const done = unit === 'pages' ? donePages : doneVerses;
  const allDone = schedule.every((d) => doneDays.has(d.day));

  const state: WirdState = allDone
    ? 'complete'
    : today < plan.startDate
      ? 'upcoming'
      : complete
        ? 'done'
        : portion.date < today
          ? 'late'
          : 'active';

  return {
    source: 'khatma',
    date: portion.date,
    day: portion.day,
    days: plan.days,
    unit,
    target,
    done,
    percent: target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0,
    pages,
    verses,
    delayDays: !complete && portion.date < today ? diffDays(today, portion.date) : 0,
    state,
    juz: portion.juz ?? null,
    fromPage: portion.fromPage,
    toPage: portion.toPage,
  };
}
