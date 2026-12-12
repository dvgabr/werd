import rawQuran from '../data/quran.json';
import type { HadithRead, Memorization, MemorizationReview, QuranRecord, ReadingSession, TafsirRead } from '../types';
import { memorizedAyahs } from './memorization';
import { parseTafsirRefId } from './tafsir';

/**
 * Reading analytics for the Quran, memorization, hadith and tafsir modules
 * (Stage 3 §7). Everything here is derived from saved records that the screens
 * pass in: there is no sample data and no percentage that is not computed from
 * rows the user actually produced.
 */

type SurahRow = { n: number; ayahs: [string, number, number, number][] };
const SURAHS = (rawQuran as unknown as { surahs: SurahRow[] }).surahs;

export type DayCount = { date: string; value: number };

export function keyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The last `days` day keys, oldest first, ending on `todayKey`. */
export function windowKeys(todayKey: string, days: number): string[] {
  const out: string[] = [];
  const base = new Date(`${todayKey}T12:00:00`);
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(keyOf(new Date(base.getTime() - i * 86400000)));
  }
  return out;
}

/** Consecutive days with activity, counting back from today (yesterday if today is still empty). */
export function streakFrom(days: Set<string>, todayKey: string): number {
  let cursor = new Date(`${todayKey}T12:00:00`);
  if (!days.has(todayKey)) cursor = new Date(cursor.getTime() - 86400000);
  let count = 0;
  while (days.has(keyOf(cursor))) {
    count += 1;
    cursor = new Date(cursor.getTime() - 86400000);
  }
  return count;
}

/** Share of days in the window that carry activity, as a whole percentage. */
export function consistencyPercent(days: Set<string>, keys: string[]): number {
  if (!keys.length) return 0;
  return Math.round((keys.filter((k) => days.has(k)).length / keys.length) * 100);
}

function daySeries(counts: Map<string, number>, keys: string[]): DayCount[] {
  return keys.map((date) => ({ date, value: Math.round((counts.get(date) ?? 0) * 10) / 10 }));
}

function addTo(map: Map<string, number>, date: string, value: number): void {
  map.set(date, (map.get(date) ?? 0) + value);
}

/* --------------------------------- Quran ---------------------------------- */

export type QuranAnalytics = {
  pagesToday: number;
  pagesWeek: number;
  pagesMonth: number;
  pagesTotal: number;
  ayatTotal: number;
  sessions: number;
  minutesTotal: number;
  daysRead: number;
  streak: number;
  consistency: number;
  juzCompleted: number;
  juzStarted: number;
  lastPosition: { surah: number; ayah: number } | null;
  pagesByDay: DayCount[];
};

/**
 * Quran reading comes from the saved `quran_records` rows only: a finished
 * reading session writes one of those rows, so counting sessions as well would
 * count the same pages twice.
 */
export function quranAnalytics(args: { records: QuranRecord[]; sessions: ReadingSession[]; todayKey: string }): QuranAnalytics {
  const { records, sessions, todayKey } = args;
  const byDay = new Map<string, number>();
  const ayatByDay = new Map<string, number>();
  let pagesTotal = 0;
  let ayatTotal = 0;
  let minutesTotal = 0;
  let lastPosition: { surah: number; ayah: number } | null = null;

  for (const r of records) {
    const pages = Math.max(0, r.pages || 0);
    const ayat = Math.max(0, (r.ayahEnd || 0) - (r.ayahStart || 0) + 1);
    addTo(byDay, r.date, pages);
    addTo(ayatByDay, r.date, ayat);
    pagesTotal += pages;
    ayatTotal += ayat;
    minutesTotal += r.minutes || 0;
    if (!lastPosition || r.surah > lastPosition.surah || (r.surah === lastPosition.surah && r.ayahEnd > lastPosition.ayah)) {
      lastPosition = { surah: r.surah, ayah: r.ayahEnd };
    }
  }

  const week = windowKeys(todayKey, 7);
  const month = windowKeys(todayKey, 30);
  const days = new Set(records.filter((r) => r.pages > 0 || r.ayahEnd > r.ayahStart).map((r) => r.date));

  // A juz counts as complete once the reading position has passed its start.
  let juzCompleted = 0;
  if (lastPosition) {
    for (let juz = 2; juz <= 30; juz += 1) {
      const start = juzStart(juz);
      if (!start) continue;
      if (start.surah < lastPosition.surah || (start.surah === lastPosition.surah && start.ayah <= lastPosition.ayah)) {
        juzCompleted += 1;
      }
    }
  }
  const juzStarted = new Set<number>();
  for (const r of records) {
    const s = SURAHS.find((x) => x.n === r.surah);
    const juz = s?.ayahs[(r.ayahStart || 1) - 1]?.[2];
    if (juz) juzStarted.add(juz);
  }

  return {
    pagesToday: byDay.get(todayKey) ?? 0,
    pagesWeek: week.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0),
    pagesMonth: month.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0),
    pagesTotal: Math.round(pagesTotal * 10) / 10,
    ayatTotal,
    sessions: sessions.length,
    minutesTotal,
    daysRead: days.size,
    streak: streakFrom(days, todayKey),
    consistency: consistencyPercent(days, month),
    juzCompleted,
    juzStarted: juzStarted.size,
    lastPosition,
    pagesByDay: daySeries(byDay, windowKeys(todayKey, 30)),
  };
}

function juzStart(juz: number): { surah: number; ayah: number } | null {
  for (const surah of SURAHS) {
    for (let i = 0; i < surah.ayahs.length; i += 1) {
      if (surah.ayahs[i][2] === juz) return { surah: surah.n, ayah: i + 1 };
    }
  }
  return null;
}

/** The page a memorized ayah sits on, read from the bundled mushaf tuples. */
export function pageOfAyah(surah: number, ayah: number): number | null {
  const s = SURAHS.find((x) => x.n === surah);
  return s?.ayahs[ayah - 1]?.[1] ?? null;
}

/* ------------------------------ Memorization ------------------------------ */

export type MemorizationAnalytics = {
  memorizedAyahs: number;
  memorizedPages: number;
  completeSurahs: number;
  newThisWeek: number;
  newThisMonth: number;
  reviewsCompleted: number;
  reviewsDue: number;
  overdue: number;
  completionRate: number;
  reviewsPerWeek: number;
  averageQuality: number | null;
  quality: { quality: number; count: number }[];
};

export function memorizationAnalytics(args: {
  memorization: Memorization[];
  reviews: MemorizationReview[];
  todayKey: string;
}): MemorizationAnalytics {
  const { memorization, reviews, todayKey } = args;
  const merged = memorizedAyahs(memorization);
  let memorizedTotal = 0;
  const pages = new Set<number>();
  let completeSurahs = 0;

  for (const [surahNo, ayahs] of merged) {
    memorizedTotal += ayahs.size;
    const row = SURAHS.find((s) => s.n === surahNo);
    if (!row) continue;
    if (ayahs.size >= row.ayahs.length) completeSurahs += 1;
    for (const a of ayahs) {
      const page = row.ayahs[a - 1]?.[1];
      if (page) pages.add(page);
    }
  }

  const week = windowKeys(todayKey, 7);
  const month = windowKeys(todayKey, 30);
  const newThisWeek = memorization.filter((m) => week.includes(m.createdAt.slice(0, 10))).length;
  const newThisMonth = memorization.filter((m) => month.includes(m.createdAt.slice(0, 10))).length;

  const completed = reviews.filter((r) => r.completedAt);
  const due = reviews.filter((r) => !r.completedAt && r.scheduledAt.slice(0, 10) <= todayKey);
  const overdue = due.filter((r) => r.scheduledAt.slice(0, 10) < todayKey).length;
  const settled = completed.length + due.length;
  const quality: { quality: number; count: number }[] = [];
  for (let q = 1; q <= 5; q += 1) {
    const count = completed.filter((r) => r.quality === q).length;
    if (count > 0) quality.push({ quality: q, count });
  }
  const rated = completed.filter((r) => typeof r.quality === 'number' && r.quality > 0);
  const averageQuality = rated.length
    ? Math.round((rated.reduce((sum, r) => sum + (r.quality || 0), 0) / rated.length) * 10) / 10
    : null;
  const completedThisMonth = completed.filter((r) => month.includes((r.completedAt || '').slice(0, 10))).length;

  return {
    memorizedAyahs: memorizedTotal,
    memorizedPages: pages.size,
    completeSurahs,
    newThisWeek,
    newThisMonth,
    reviewsCompleted: completed.length,
    reviewsDue: due.length,
    overdue,
    completionRate: settled ? Math.round((completed.length / settled) * 100) : 0,
    reviewsPerWeek: Math.round((completedThisMonth / 30) * 7 * 10) / 10,
    averageQuality,
    quality,
  };
}

/* --------------------------------- Hadith --------------------------------- */

export type HadithCollectionProgress = { id: string; nameAr: string; read: number; total: number; percent: number };

export type HadithAnalytics = {
  total: number;
  distinct: number;
  today: number;
  week: number;
  month: number;
  activeDays: number;
  dailyAverage: number;
  consistency: number;
  streak: number;
  collections: HadithCollectionProgress[];
};

export function hadithAnalytics(args: {
  reads: HadithRead[];
  todayKey: string;
  collections: { id: string; nameAr: string; count: number }[];
  collectionOf: (hadithId: string) => string | null;
}): HadithAnalytics {
  const { reads, todayKey, collections, collectionOf } = args;
  const byDay = new Map<string, number>();
  for (const r of reads) addTo(byDay, r.readAt.slice(0, 10), 1);
  const days = new Set(reads.map((r) => r.readAt.slice(0, 10)));
  const week = windowKeys(todayKey, 7);
  const month = windowKeys(todayKey, 30);
  const monthTotal = month.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0);
  const activeDays = month.filter((k) => (byDay.get(k) ?? 0) > 0).length;

  const readIds = new Set(reads.map((r) => r.hadithId));
  const perCollection = new Map<string, number>();
  for (const id of readIds) {
    const c = collectionOf(id);
    if (c) perCollection.set(c, (perCollection.get(c) ?? 0) + 1);
  }

  return {
    total: reads.length,
    distinct: readIds.size,
    today: byDay.get(todayKey) ?? 0,
    week: week.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0),
    month: monthTotal,
    activeDays,
    dailyAverage: activeDays ? Math.round((monthTotal / activeDays) * 10) / 10 : 0,
    consistency: consistencyPercent(days, month),
    streak: streakFrom(days, todayKey),
    collections: collections.map((c) => {
      const read = perCollection.get(c.id) ?? 0;
      return { id: c.id, nameAr: c.nameAr, read, total: c.count, percent: c.count ? Math.round((read / c.count) * 100) : 0 };
    }),
  };
}

/* --------------------------------- Tafsir --------------------------------- */

export type TafsirAnalytics = {
  total: number;
  distinct: number;
  today: number;
  week: number;
  month: number;
  minutesTotal: number;
  completion: number;
  activeDays: number;
  consistency: number;
};

export function tafsirAnalytics(args: { reads: TafsirRead[]; todayKey: string; available: number }): TafsirAnalytics {
  const { reads, todayKey, available } = args;
  const byDay = new Map<string, number>();
  for (const r of reads) addTo(byDay, r.readAt.slice(0, 10), 1);
  const days = new Set(reads.map((r) => r.readAt.slice(0, 10)));
  const week = windowKeys(todayKey, 7);
  const month = windowKeys(todayKey, 30);
  const distinct = new Set(
    reads.map((r) => {
      const parsed = parseTafsirRefId(r.tafsirId);
      // The same ayah in two tafsirs is still one explained ayah.
      return parsed ? `${parsed.surah}:${parsed.ayah}` : r.tafsirId;
    }),
  ).size;
  return {
    total: reads.length,
    distinct,
    today: byDay.get(todayKey) ?? 0,
    week: week.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0),
    month: month.reduce((sum, k) => sum + (byDay.get(k) ?? 0), 0),
    minutesTotal: Math.round(reads.reduce((sum, r) => sum + (r.durationSeconds || 0), 0) / 60),
    completion: available ? Math.round((distinct / available) * 100) : 0,
    activeDays: month.filter((k) => (byDay.get(k) ?? 0) > 0).length,
    consistency: consistencyPercent(days, month),
  };
}
