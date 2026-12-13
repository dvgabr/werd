import type { TafsirEntry } from '../content/tafsir';
import { quranProvider } from '../content';
import type { ReaderAlign, TafsirRead } from '../types';

export type TafsirSurah = {
  number: number;
  name: string;
  entries: TafsirEntry[];
};

/** The surah number is the first half of the entry ref, e.g. `2:255`. */
export function tafsirSurahNumber(entry: TafsirEntry): number {
  const value = Number(entry.ref.split(':')[0]);
  return Number.isFinite(value) ? value : 0;
}

/** Group the bundled tafsir into its surahs, in mushaf order. */
export function groupTafsirBySurah(entries: TafsirEntry[]): TafsirSurah[] {
  const map = new Map<number, TafsirSurah>();
  for (const entry of entries) {
    const number = tafsirSurahNumber(entry);
    const existing = map.get(number);
    if (existing) existing.entries.push(entry);
    else map.set(number, { number, name: entry.surah, entries: [entry] });
  }
  return [...map.values()].sort((a, b) => a.number - b.number);
}

export type TafsirProgress = { read: number; total: number; percent: number; readIds: Set<string> };

/** Distinct reads only: reading the same ayah twice is still one ayah. */
export function tafsirProgress(entries: TafsirEntry[], reads: TafsirRead[]): TafsirProgress {
  const readIds = new Set(reads.map((read) => read.tafsirId));
  const read = entries.filter((entry) => readIds.has(entry.id)).length;
  const total = entries.length;
  return { read, total, percent: total ? Math.round((read / total) * 100) : 0, readIds };
}

/** Where reading should continue: the first unread ayah, or the last one. */
export function tafsirResumeEntry(entries: TafsirEntry[], reads: TafsirRead[]): TafsirEntry | null {
  const readIds = new Set(reads.map((read) => read.tafsirId));
  return entries.find((entry) => !readIds.has(entry.id)) ?? entries[entries.length - 1] ?? null;
}

/** Number of ayat in the bundled mushaf (6236 in the Madani numbering). */
export const QURAN_AYAH_COUNT = quranProvider.surahs.reduce((sum, surah) => sum + surah.ayahs.length, 0);

/**
 * A full-Quran tafsir read is identified by its source and the ayah it explains.
 * The composite id means the same ayah in two different tafsirs counts twice,
 * while repeated reads of one ayah count once.
 */
export type TafsirRef = { sourceId: string; surah: number; ayah: number };

export function tafsirRefId(sourceId: string, surah: number, ayah: number): string {
  return `tf:${sourceId}:${surah}:${ayah}`;
}

export function parseTafsirRefId(id: string | null | undefined): TafsirRef | null {
  if (!id) return null;
  const match = /^tf:([a-z0-9-]+):(\d+):(\d+)$/i.exec(id.trim());
  if (!match) return null;
  const surah = Number(match[2]);
  const ayah = Number(match[3]);
  if (!Number.isInteger(surah) || !Number.isInteger(ayah) || surah < 1 || surah > 114 || ayah < 1) return null;
  return { sourceId: match[1], surah, ayah };
}

/** Distinct ayat of one source, keyed `surah:ayah`. */
export function tafsirReadAyahs(reads: TafsirRead[], sourceId: string): Set<string> {
  const ayahs = new Set<string>();
  for (const read of reads) {
    const parsed = parseTafsirRefId(read.tafsirId);
    if (parsed?.sourceId === sourceId) ayahs.add(`${parsed.surah}:${parsed.ayah}`);
  }
  return ayahs;
}

/** Read ayat of one source grouped by surah, for the 114-row surah list. */
export function tafsirReadsBySurah(reads: TafsirRead[], sourceId: string): Map<number, Set<number>> {
  const bySurah = new Map<number, Set<number>>();
  for (const read of reads) {
    const parsed = parseTafsirRefId(read.tafsirId);
    if (!parsed || parsed.sourceId !== sourceId) continue;
    const ayahs = bySurah.get(parsed.surah) ?? new Set<number>();
    ayahs.add(parsed.ayah);
    bySurah.set(parsed.surah, ayahs);
  }
  return bySurah;
}

export type SourceProgress = { read: number; total: number; percent: number };

/** Overall progress in one tafsir across the whole mushaf. */
export function tafsirSourceProgress(reads: TafsirRead[], sourceId: string): SourceProgress {
  const read = tafsirReadAyahs(reads, sourceId).size;
  const total = QURAN_AYAH_COUNT;
  return { read, total, percent: total ? Math.round((read / total) * 100) : 0 };
}

export type SurahProgress = SourceProgress & { readAyahs: Set<number> };

/** Progress in one surah, counted against that surah's ayah count. */
export function tafsirSurahProgress(
  reads: TafsirRead[],
  sourceId: string,
  surah: number,
  ayahCount: number,
): SurahProgress {
  const readAyahs = tafsirReadsBySurah(reads, sourceId).get(surah) ?? new Set<number>();
  const read = [...readAyahs].filter((ayah) => ayah >= 1 && ayah <= ayahCount).length;
  return {
    read,
    total: ayahCount,
    percent: ayahCount ? Math.round((read / ayahCount) * 100) : 0,
    readAyahs,
  };
}

/** The first ayah not read in this tafsir, or the last one when all are read. */
export function tafsirResumeAyah(
  reads: TafsirRead[],
  sourceId: string,
  surah: number,
  ayahCount: number,
): number | null {
  if (ayahCount < 1) return null;
  const { readAyahs } = tafsirSurahProgress(reads, sourceId, surah, ayahCount);
  for (let ayah = 1; ayah <= ayahCount; ayah += 1) {
    if (!readAyahs.has(ayah)) return ayah;
  }
  return ayahCount;
}

/* --------------------------- reading preferences --------------------------- */

export const TAFSIR_FONT_MIN = 13;
export const TAFSIR_FONT_MAX = 27;
export const TAFSIR_FONT_STEP = 2;
export const DEFAULT_TAFSIR_FONT_SIZE = 15;

/** Snap a stored size onto the supported 13, 15, … 27 scale. */
export function clampTafsirFontSize(value: unknown): number {
  const raw = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_TAFSIR_FONT_SIZE;
  const steps = Math.round((raw - TAFSIR_FONT_MIN) / TAFSIR_FONT_STEP);
  const snapped = TAFSIR_FONT_MIN + Math.max(0, steps) * TAFSIR_FONT_STEP;
  return Math.min(TAFSIR_FONT_MAX, Math.max(TAFSIR_FONT_MIN, snapped));
}

/** Move one step up or down; the ends of the scale stay put. */
export function stepTafsirFontSize(current: unknown, delta: number): number {
  const size = clampTafsirFontSize(current);
  if (delta === 0) return size;
  return clampTafsirFontSize(size + Math.sign(delta) * TAFSIR_FONT_STEP);
}

/** Commentary lines need room for Arabic diacritics; keep the ratio in one place. */
/** The commentary can be right, centre, left aligned or justified to both edges. */
export type TafsirAlign = ReaderAlign | 'justify';
export const TAFSIR_ALIGN_OPTIONS: TafsirAlign[] = ['right', 'center', 'left', 'justify'];

export function resolveTafsirAlign(value: unknown): TafsirAlign {
  return TAFSIR_ALIGN_OPTIONS.includes(value as TafsirAlign) ? (value as TafsirAlign) : 'right';
}

export type TafsirSpacing = 'normal' | 'wide';

export function resolveTafsirSpacing(value: unknown): TafsirSpacing {
  return value === 'wide' ? 'wide' : 'normal';
}

export function tafsirLineHeight(fontSize: unknown, spacing?: unknown): number {
  return Math.round(clampTafsirFontSize(fontSize) * (resolveTafsirSpacing(spacing) === 'wide' ? 2.2 : 1.9));
}

/** The ayah shown above the commentary scales with it, keeping the same ratio. */
export function tafsirAyahSize(fontSize: unknown): number {
  return Math.round(clampTafsirFontSize(fontSize) * 1.45);
}

export function tafsirAyahLineHeight(fontSize: unknown): number {
  return Math.round(tafsirAyahSize(fontSize) * 1.8);
}
