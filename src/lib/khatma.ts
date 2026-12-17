import rawQuran from '../data/quran.json';
import type { KhatmaPlan } from '../types';
import { addDays, dayKey, fromKey } from './format';
import { surahLabel } from '../content/quran';

/** The printed mushaf has 604 pages; every khatma is generated over all of them. */
export const KHATMA_PAGES = 604;

export type KhatmaDay = {
  /** 1-based day number inside the plan. */
  day: number;
  /** ISO day the portion belongs to. */
  date: string;
  fromPage: number;
  toPage: number;
  pages: number;
  /** Set when the day follows one of the Quran's 30 juz. */
  juz?: number;
};

export type KhatmaState = 'upcoming' | 'active' | 'ended';

export type KhatmaStats = {
  schedule: KhatmaDay[];
  today: KhatmaDay | null;
  todayDone: boolean;
  pagesDone: number;
  daysDone: number;
  percent: number;
  state: KhatmaState;
  complete: boolean;
  lastDate: string;
};

export type KhatmaRecord = {
  surah: number;
  ayahStart: number;
  ayahEnd: number;
  pages: number;
};

type RawSurah = { n: number; ayahs: [string, number, number, number][] };
const SURAHS = (rawQuran as unknown as { surahs: RawSurah[] }).surahs;

/** The Quran has 30 juz; a 30-day khatma follows them instead of equal pages. */
export const KHATMA_JUZ = 30;

export type KhatmaJuzRange = { juz: number; fromPage: number; toPage: number };

let juzRangesCache: KhatmaJuzRange[] | null = null;

/**
 * The page range of each juz, read from the bundled ayah data (the `juz` field
 * of every ayah). A page can hold the end of one juz and the start of the next,
 * so a juz owns the pages up to the one before the next juz begins; the last juz
 * runs to the end of the book. Together the ranges cover all 604 pages once.
 */
export function khatmaJuzRanges(): KhatmaJuzRange[] {
  if (!juzRangesCache) {
    const starts = new Map<number, number>();
    for (const surah of SURAHS) {
      for (const ayah of surah.ayahs) {
        const page = ayah[1];
        const juz = ayah[2];
        if (juz < 1 || juz > KHATMA_JUZ) continue;
        const known = starts.get(juz);
        if (known === undefined || page < known) starts.set(juz, page);
      }
    }
    const out: KhatmaJuzRange[] = [];
    for (let juz = 1; juz <= KHATMA_JUZ; juz += 1) {
      const fromPage = starts.get(juz);
      if (fromPage === undefined) continue;
      const next = starts.get(juz + 1);
      out.push({ juz, fromPage, toPage: next ? next - 1 : KHATMA_PAGES });
    }
    juzRangesCache = out;
  }
  return juzRangesCache;
}

/** A plan longer than the book itself would leave days with no pages. */
export function normaliseKhatmaDays(days: number): number {
  if (!Number.isFinite(days)) return 1;
  return Math.max(1, Math.min(KHATMA_PAGES, Math.floor(days)));
}

/**
 * Build the daily portions.
 *
 * A 30-day khatma is not a page average: it follows the Quran's own 30 juz, so
 * each day is one part (its page count varies slightly). Every other duration
 * is split into equal consecutive page chunks, with the remainder spread over
 * the first days so the totals always add up to 604.
 */
export function khatmaSchedule(plan: Pick<KhatmaPlan, 'startDate' | 'days'>): KhatmaDay[] {
  const days = normaliseKhatmaDays(plan.days);
  const start = fromKey(plan.startDate);
  const juz = days === KHATMA_JUZ ? khatmaJuzRanges() : [];
  const useJuz = juz.length === KHATMA_JUZ && juz.every((r) => r.toPage >= r.fromPage);

  const out: KhatmaDay[] = [];
  if (useJuz) {
    for (let i = 0; i < juz.length; i += 1) {
      const range = juz[i];
      out.push({
        day: i + 1,
        date: dayKey(addDays(start, i)),
        fromPage: range.fromPage,
        toPage: range.toPage,
        pages: range.toPage - range.fromPage + 1,
        juz: range.juz,
      });
    }
    return out;
  }

  const base = Math.floor(KHATMA_PAGES / days);
  const remainder = KHATMA_PAGES % days;
  let fromPage = 1;
  for (let i = 0; i < days; i += 1) {
    const pages = base + (i < remainder ? 1 : 0);
    const toPage = fromPage + pages - 1;
    out.push({
      day: i + 1,
      date: dayKey(addDays(start, i)),
      fromPage,
      toPage,
      pages,
    });
    fromPage = toPage + 1;
  }
  return out;
}

/** How many pages a duration gives per day, for the generator preview. */
export function khatmaPagesPerDay(days: number): { min: number; max: number } {
  const total = normaliseKhatmaDays(days);
  if (total === KHATMA_JUZ) {
    const ranges = khatmaJuzRanges();
    if (ranges.length === KHATMA_JUZ) {
      const pages = ranges.map((r) => r.toPage - r.fromPage + 1);
      return { min: Math.min(...pages), max: Math.max(...pages) };
    }
  }
  return { min: Math.floor(KHATMA_PAGES / total), max: Math.ceil(KHATMA_PAGES / total) };
}

/** The furthest page the completed marks reach, 0 when nothing is marked. */
export function khatmaMarksMax(plan: KhatmaPlan, schedule = khatmaSchedule(plan)): number {
  let max = 0;
  for (const day of plan.completed) {
    const row = schedule.find((d) => d.day === day);
    if (row && row.toPage > max) max = row.toPage;
  }
  return max;
}

/**
 * The page the reader has actually reached: the page he entered, or the last
 * page of the furthest day he marked, whichever is further. Older plans carry
 * no page, so their marks are the only source and nothing is lost.
 */
export function khatmaPosition(plan: KhatmaPlan, schedule = khatmaSchedule(plan)): number {
  const entered = Number.isFinite(plan.page) ? Math.round(plan.page as number) : 0;
  return Math.max(0, Math.min(KHATMA_PAGES, Math.max(entered, khatmaMarksMax(plan, schedule))));
}

export type KhatmaProgress = KhatmaStats & {
  /** Page reached, 0 before the first page. */
  position: number;
  /** Pages still to read, never negative. */
  remaining: number;
  /** Days from today to the last day of the plan, inclusive; 0 once it ended. */
  daysLeft: number;
  /** Pages the reader needs per day to finish on time, from the real position. */
  targetPerDay: number;
  /** The portion that follows the page reached: what to read next. */
  fromPage: number;
  toPage: number;
  /** Pages read past today's own portion, carried into the days after it. */
  surplus: number;
};

/**
 * Progress measured from the page reached rather than from the marks alone, so
 * reading ahead counts and the daily target shrinks as pages land.
 */
export function khatmaProgress(plan: KhatmaPlan, today = dayKey()): KhatmaProgress {
  const schedule = khatmaSchedule(plan);
  const position = khatmaPosition(plan, schedule);
  const remaining = Math.max(0, KHATMA_PAGES - position);
  const lastDate = schedule[schedule.length - 1]?.date ?? plan.startDate;
  const daysLeftRaw = schedule.filter((d) => d.date >= today && d.date <= lastDate).length;
  // A finished khatma has nothing left to read, so it shows no days left.
  const daysLeft = remaining === 0 ? 0 : daysLeftRaw;
  const targetPerDay = remaining === 0 ? 0 : daysLeft > 0 ? Math.ceil(remaining / daysLeft) : remaining;
  const todayRow = schedule.find((d) => d.date === today) ?? null;
  const marks = new Set(plan.completed);
  const daysDone = schedule.filter((d) => marks.has(d.day) || d.toPage <= position).length;
  const fromPage = Math.min(KHATMA_PAGES, position + 1);
  const toPage = Math.min(KHATMA_PAGES, position + Math.max(1, targetPerDay));
  const surplus = todayRow ? Math.max(0, position - todayRow.toPage) : 0;
  return {
    schedule,
    today: todayRow,
    todayDone: todayRow ? marks.has(todayRow.day) || position >= todayRow.toPage : false,
    position,
    remaining,
    daysLeft,
    targetPerDay,
    fromPage,
    toPage,
    surplus,
    pagesDone: position,
    daysDone,
    percent: Math.round((position / KHATMA_PAGES) * 100),
    state: today < plan.startDate ? 'upcoming' : today > lastDate ? 'ended' : 'active',
    complete: position >= KHATMA_PAGES,
    lastDate,
  };
}

/** Mark one day read. The page position keeps whatever is further along. */
export function khatmaMarkDay(plan: KhatmaPlan, day: number): KhatmaPlan {
  if (plan.completed.includes(day)) return plan;
  return { ...plan, completed: [...plan.completed, day].sort((a, b) => a - b) };
}

/**
 * Undo a marked day. The position drops back only to what the remaining marks
 * and an entered page still support, so progress he reported by page survives.
 */
export function khatmaUnmarkDay(plan: KhatmaPlan, day: number): KhatmaPlan {
  // The entered page is independent of the marks and the position is the further
  // of the two, so dropping a mark simply re-derives it.
  return { ...plan, completed: plan.completed.filter((d) => d !== day) };
}

/** Record the page actually reached. Reading ahead is progress, not an error. */
/**
 * Set the page he reached. It moves in both directions: typing a lower page is
 * how a mistake is corrected, so nothing here keeps the larger value.
 */
export function khatmaSetPage(plan: KhatmaPlan, page: number): KhatmaPlan {
  const target = Math.max(1, Math.min(KHATMA_PAGES, Math.round(page)));
  if (target === plan.page) return plan;
  return { ...plan, previousPage: plan.page ?? plan.previousPage, page: target };
}

/**
 * The plan after he says he has reached a page: the page itself, and exactly the
 * days that page finishes marked read. Days it no longer reaches go back to
 * unread, so the plan follows him down as well as up.
 */
export function khatmaReachPage(plan: KhatmaPlan, page: number): KhatmaPlan {
  const target = Math.max(1, Math.min(KHATMA_PAGES, Math.round(page)));
  return {
    ...khatmaSetPage(plan, target),
    completed: khatmaCoveredDays(plan, target),
  };
}

/**
 * The days a page entry has already finished.
 *
 * When he types a page past today's portion, the days that page covers are read
 * in full, so they are marked read instead of leaving the plan behind what he
 * actually read. A day counts only when the page reaches its last page.
 */
export function khatmaCoveredDays(
  plan: Pick<KhatmaPlan, 'startDate' | 'days'>,
  page: number,
): number[] {
  const target = Math.max(1, Math.min(KHATMA_PAGES, Math.round(page)));
  return khatmaSchedule(plan)
    .filter((day) => day.toPage <= target)
    .map((day) => day.day);
}

/**
 * The page a typed entry means, or null when it is not a page.
 *
 * Arabic-Indic digits are accepted as well as Latin ones: the app shows Latin
 * digits in its numbers, but a phone keyboard in Arabic types ٤٢, and a page he
 * cannot enter is a page he cannot record.
 */
export function khatmaPageFromInput(text: string): number | null {
  const digits = String(text)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^0-9]/g, '');
  if (!digits) return null;
  const page = Number(digits);
  if (!Number.isFinite(page) || page < 1 || page > KHATMA_PAGES) return null;
  return page;
}

/** The note a page entry's reading records carry: one set per day. */
export function khatmaPageNote(planId: string, date: string): string {
  return `khatma-page:${planId}:${date}`;
}

/**
 * The first page a page entry still has to record as read: the page after
 * everything this khatma has already counted, whether that came from a marked
 * portion or from an earlier entry on the same day.
 */
export function khatmaPageRecordFrom(plan: KhatmaPlan, date: string): number {
  if (plan.pageRecord && plan.pageRecord.date === date) return plan.pageRecord.from;
  return khatmaPosition(plan) + 1;
}

/** Put the entered page back to the one before it. */
export function khatmaUndoPage(plan: KhatmaPlan): KhatmaPlan {
  if (plan.page === undefined) return plan;
  return { ...plan, page: plan.previousPage, previousPage: undefined };
}

export function khatmaStats(plan: KhatmaPlan, today = dayKey()): KhatmaStats {
  const schedule = khatmaSchedule(plan);
  const valid = new Set(schedule.map((d) => d.day));
  const done = new Set(plan.completed.filter((d) => valid.has(d)));
  // The page reached wins over the marks: reading ahead counts as progress.
  const pagesDone = khatmaPosition(plan, schedule);
  const todayDay = schedule.find((d) => d.date === today) ?? null;
  const lastDate = schedule[schedule.length - 1]?.date ?? plan.startDate;
  const state: KhatmaState = today < plan.startDate ? 'upcoming' : today > lastDate ? 'ended' : 'active';
  return {
    schedule,
    today: todayDay,
    todayDone: todayDay ? done.has(todayDay.day) : false,
    pagesDone,
    daysDone: done.size,
    percent: Math.round((pagesDone / KHATMA_PAGES) * 100),
    state,
    complete: pagesDone >= KHATMA_PAGES,
    lastDate,
  };
}

/**
 * The surah ranges that make up a page portion. A record can only name one surah,
 * so a portion that crosses a surah boundary becomes one record per surah.
 * Each page is counted once, which keeps the reading total equal to the portion.
 */
export function khatmaPortionRecords(day: Pick<KhatmaDay, 'fromPage' | 'toPage'>): KhatmaRecord[] {
  const seenPages = new Set<number>();
  const out: KhatmaRecord[] = [];
  for (const surah of SURAHS) {
    let first = 0;
    let last = 0;
    let pages = 0;
    for (let i = 0; i < surah.ayahs.length; i += 1) {
      const page = surah.ayahs[i][1];
      if (page < day.fromPage || page > day.toPage) continue;
      if (!first) first = i + 1;
      last = i + 1;
      if (!seenPages.has(page)) {
        seenPages.add(page);
        pages += 1;
      }
    }
    if (first && pages > 0) out.push({ surah: surah.n, ayahStart: first, ayahEnd: last, pages });
  }
  return out;
}

export type KhatmaAyahRef = { surah: number; name: string; ayah: number };

/**
 * The first and last ayah a page range covers, read from the bundled Quran's own
 * page and ayah data. Nothing is estimated: a page with no ayah in the bundle
 * gives null rather than a made-up reference.
 */
export function khatmaPortionEnds(
  fromPage: number,
  toPage: number,
): { start: KhatmaAyahRef; end: KhatmaAyahRef } | null {
  let start: KhatmaAyahRef | null = null;
  let end: KhatmaAyahRef | null = null;
  for (const surah of SURAHS) {
    for (let i = 0; i < surah.ayahs.length; i += 1) {
      const page = surah.ayahs[i][1];
      if (page < fromPage || page > toPage) continue;
      const ref = { surah: surah.n, name: surahLabel(surah.n), ayah: i + 1 };
      if (!start) start = ref;
      end = ref;
    }
  }
  return start && end ? { start, end } : null;
}

/** One line naming the ayat a day's portion starts and ends on. */
export function khatmaPortionRangeLabel(fromPage: number, toPage: number, format: (n: number) => string): string {
  const ends = khatmaPortionEnds(fromPage, toPage);
  if (!ends) return '';
  if (ends.start.surah === ends.end.surah) {
    return `${ends.start.name} ${format(ends.start.surah)}:${format(ends.start.ayah)}–${format(ends.end.ayah)}`;
  }
  return `${ends.start.name} ${format(ends.start.surah)}:${format(ends.start.ayah)} — ${ends.end.name} ${format(ends.end.surah)}:${format(ends.end.ayah)}`;
}

/** How many ayat sit inside a page portion, counted once across surahs. */
export function khatmaPortionVerses(day: Pick<KhatmaDay, 'fromPage' | 'toPage'>): number {
  return khatmaPortionRecords(day).reduce((sum, r) => sum + (r.ayahEnd - r.ayahStart + 1), 0);
}
