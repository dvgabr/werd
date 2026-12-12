import type { QuranRecord } from '../types';
import { dayKey } from './format';

export type QuranProgress = {
  pagesTotal: number;
  daysRead: number;
  streak: number;
  avgPerDay: number;
  juz: number;
  last: QuranRecord | null;
  week: { date: string; pages: number }[];
};

const PAGES_PER_JUZ = 20.1;

export type QuranPeriod = { pages: number; verses: number; sessions: number; daysRead: number };

/** Totals for the last `days` days, computed from the stored reading records. */
export function quranPeriod(records: QuranRecord[], days: number): QuranPeriod {
  const from = new Date();
  from.setDate(from.getDate() - (days - 1));
  const fromKey = dayKey(from);
  const inRange = records.filter((r) => r.date >= fromKey);
  const byDate = new Map<string, number>();
  let verses = 0;
  for (const r of inRange) {
    byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.pages);
    verses += Math.max(1, r.ayahEnd - r.ayahStart + 1);
  }
  let pages = 0;
  let daysRead = 0;
  for (const p of byDate.values()) {
    pages += p;
    if (p > 0) daysRead += 1;
  }
  return { pages: Math.round(pages * 10) / 10, verses, sessions: inRange.length, daysRead };
}

/** Real numbers only: everything here is computed from the stored reading records. */
export function quranProgress(records: QuranRecord[], days = 7): QuranProgress {
  const byDate = new Map<string, number>();
  for (const r of records) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.pages);

  let pagesTotal = 0;
  let daysRead = 0;
  for (const pages of byDate.values()) {
    pagesTotal += pages;
    if (pages > 0) daysRead += 1;
  }

  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 400; i += 1) {
    const key = dayKey(cursor);
    const pages = byDate.get(key) ?? 0;
    if (pages > 0) {
      streak += 1;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  const last = [...records].sort((a, b) => (a.date === b.date ? b.ayahEnd - a.ayahEnd : a.date < b.date ? 1 : -1))[0] ?? null;

  const week: { date: string; pages: number }[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    week.push({ date: key, pages: Math.round((byDate.get(key) ?? 0) * 10) / 10 });
  }

  return {
    pagesTotal: Math.round(pagesTotal * 10) / 10,
    daysRead,
    streak,
    avgPerDay: daysRead ? Math.round((pagesTotal / daysRead) * 10) / 10 : 0,
    juz: Math.floor(pagesTotal / PAGES_PER_JUZ),
    last,
    week,
  };
}
