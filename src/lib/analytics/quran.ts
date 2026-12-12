import { memorizedAyahs } from '../memorization';
import { addDaysKey } from '../habits';
import type { AnalyticsRows } from './engine';
import type { PeriodRange } from './types';

/** Reading totals for a period. Pages read and Ayahs read are kept apart. */
export function quranReadingStats(rows: AnalyticsRows, range: PeriodRange) {
  const inRange = rows.quran.filter((r) => r.date >= range.fromKey && r.date <= range.toKey);
  let pages = 0;
  let ayat = 0;
  let minutes = 0;
  const days = new Set<string>();
  for (const record of inRange) {
    pages += Math.max(0, record.pages || 0);
    ayat += Math.max(0, (record.ayahEnd || 0) - (record.ayahStart || 0) + 1);
    minutes += Math.max(0, record.minutes || 0);
    days.add(record.date);
  }
  let daysInRange = 0;
  let cursor = range.fromKey;
  let guard = 0;
  while (cursor <= range.toKey && guard < 4000) {
    daysInRange += 1;
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return {
    pages,
    ayat,
    minutes,
    sessions: inRange.length,
    daysRead: days.size,
    averageDailyPages: daysInRange ? Math.round((pages / daysInRange) * 10) / 10 : 0,
  };
}

/** Memorized Ayahs counted once, however the ranges overlap. */
export function memorizationTotals(rows: AnalyticsRows) {
  const memorized = memorizedAyahs(rows.memorization);
  let ayat = 0;
  for (const set of memorized.values()) ayat += set.size;
  return { memorizedAyat: ayat, ranges: rows.memorization.length };
}

/** Revision work for a period, plus what is still owed today. */
export function revisionTotals(rows: AnalyticsRows, range: PeriodRange, todayKey: string) {
  let completed = 0;
  let due = 0;
  let overdue = 0;
  for (const review of rows.reviews) {
    const scheduled = review.scheduledAt.slice(0, 10);
    if (review.completedAt) {
      const done = review.completedAt.slice(0, 10);
      if (done >= range.fromKey && done <= range.toKey) completed += 1;
    } else if (scheduled === todayKey) {
      due += 1;
    } else if (scheduled < todayKey) {
      overdue += 1;
    }
  }
  return { completed, due, overdue };
}
