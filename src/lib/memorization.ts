import rawQuran from '../data/quran.json';
import type { Memorization } from '../types';

type SurahRow = { n: number; ayahs: [string, number, number, number][] };
const SURAHS = (rawQuran as unknown as { surahs: SurahRow[] }).surahs;

export type MemoState = 'none' | 'partial' | 'complete' | 'needsRevision';

export type SurahMemo = {
  surah: number;
  total: number;
  memorized: number;
  state: MemoState;
};

/** Days after which a memorized range counts as needing revision. */
export const REVISION_STALE_DAYS = 21;

function dayDiff(fromIso: string | null, toIso: string): number {
  if (!fromIso) return Number.POSITIVE_INFINITY;
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return Number.POSITIVE_INFINITY;
  return Math.round((to - from) / 86400000);
}

/**
 * The set of ayahs actually memorized, merged so overlapping ranges never count
 * twice. This is what the map and the totals are computed from: a surah is only
 * "complete" when every one of its ayahs is inside some range.
 */
export function memorizedAyahs(ranges: Memorization[]): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  for (const range of ranges) {
    const from = Math.max(1, Math.min(range.ayahStart, range.ayahEnd));
    const to = Math.max(range.ayahStart, range.ayahEnd);
    const set = out.get(range.surah) ?? new Set<number>();
    for (let a = from; a <= to; a += 1) set.add(a);
    out.set(range.surah, set);
  }
  return out;
}

/** True when the range has not been reviewed for REVISION_STALE_DAYS, or is overdue. */
export function needsRevision(range: Memorization, nowIso: string): boolean {
  if (range.nextReview) {
    // Due today is due, not overdue: only a review scheduled before today counts.
    const due = range.nextReview.slice(0, 10);
    const today = nowIso.slice(0, 10);
    if (due < today) return true;
  }
  // Never reviewed: measure from when it was memorized, not from "forever ago".
  return dayDiff(range.lastReview ?? range.createdAt, nowIso) >= REVISION_STALE_DAYS;
}

export function surahMemo(surah: number, ranges: Memorization[], nowIso: string): SurahMemo {
  const total = SURAHS.find((s) => s.n === surah)?.ayahs.length ?? 0;
  const set = memorizedAyahs(ranges).get(surah) ?? new Set<number>();
  const memorized = set.size;
  const stale = ranges.some((r) => r.surah === surah && needsRevision(r, nowIso));
  let state: MemoState = 'none';
  if (memorized > 0) state = memorized >= total && total > 0 ? 'complete' : 'partial';
  if (state !== 'none' && stale) state = 'needsRevision';
  return { surah, total, memorized, state };
}

export function memoOverview(ranges: Memorization[], nowIso: string) {
  const merged = memorizedAyahs(ranges);
  const surahs: SurahMemo[] = [...merged.keys()].sort((a, b) => a - b).map((n) => surahMemo(n, ranges, nowIso));
  const memorizedAyahsTotal = surahs.reduce((sum, s) => sum + s.memorized, 0);
  const totalAyahs = SURAHS.reduce((sum, s) => sum + s.ayahs.length, 0);
  const completeSurahs = surahs.filter((s) => s.state === 'complete').length;
  // Juz are approximated by the juz number of each memorized ayah.
  const juzDone = new Set<number>();
  for (const [surahNo, ayahs] of merged) {
    const row = SURAHS.find((s) => s.n === surahNo);
    if (!row) continue;
    for (const a of ayahs) {
      const juz = row.ayahs[a - 1]?.[2];
      if (juz) juzDone.add(juz);
    }
  }
  return {
    surahs,
    memorizedAyahs: memorizedAyahsTotal,
    totalAyahs,
    percent: totalAyahs ? Math.round((memorizedAyahsTotal / totalAyahs) * 1000) / 10 : 0,
    completeSurahs,
    touchedJuz: juzDone.size,
    dueCount: ranges.filter((r) => needsRevision(r, nowIso)).length,
  };
}


export type PickedSurah = { surah: number; from: number; to: number };

/**
 * One memorization entry per picked surah. Each surah keeps its own Ayah range,
 * so a multi-surah add is never merged into a single record, and a range is
 * clamped to the surah's real length.
 */
export function buildMemorizationEntries(args: {
  picked: PickedSurah[];
  surahLength: (surah: number) => number;
  kind: 'new' | 'revision';
  today: string;
}): Omit<Memorization, 'id' | 'createdAt'>[] {
  const seen = new Set<number>();
  const out: Omit<Memorization, 'id' | 'createdAt'>[] = [];
  for (const item of args.picked) {
    if (seen.has(item.surah)) continue;
    seen.add(item.surah);
    const length = Math.max(1, args.surahLength(item.surah));
    const start = Math.max(1, Math.min(item.from, length));
    const end = Math.max(start, Math.min(item.to, length));
    out.push({
      surah: item.surah,
      ayahStart: start,
      ayahEnd: end,
      kind: args.kind,
      quality: null,
      lastReview: null,
      nextReview: args.today,
      notes: null,
      difficulty: null,
      durationMinutes: 0,
      type: args.kind === 'revision' ? 'revision' : 'new',
    });
  }
  return out;
}
