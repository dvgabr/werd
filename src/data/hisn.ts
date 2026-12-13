import raw from './hisn.json';

/**
 * The complete Hisn al-Muslim adhkar, bundled offline from
 * https://github.com/asellam/HisnElMuslim/blob/main/hisn.json
 *
 * The source keeps each chapter as `{ Audio, Adhkar: [...] }`, and every
 * invocation carries its own repeat count and reference, so the reader can
 * show both without guessing.
 */

type RawEntry = { Text: string; Count: number | string; Reference: string };
type RawChapter = { Audio?: string; Adhkar: RawEntry[] };

export type HisnEntry = {
  text: string;
  /** How many times the invocation is said, from the book itself. */
  count: number;
  /** The hadith reference printed with the invocation. */
  reference: string;
};

export type HisnChapter = {
  /** Stable id derived from the source order, e.g. `hisn-27`. */
  id: string;
  /** 1-based chapter number in the bundled book. */
  number: number;
  title: string;
  /** Chapter recitation audio from the source, when available. */
  audio: string | null;
  /** The invocations of the chapter, in source order. */
  entries: HisnEntry[];
};

/** Trim and collapse the whitespace on a single line (titles and references). */
function cleanLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Invocation text keeps its paragraph breaks: the book uses Windows line breaks
 * to put a basmala, a repeated line, or a condition on its own line. The breaks
 * are normalised to `\n` so every platform renders them the same way, while the
 * spaces inside each line are collapsed.
 */
function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function toCount(value: number | string): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export const HISN_CHAPTERS: HisnChapter[] = Object.entries(raw as Record<string, RawChapter>)
  .map(([title, chapter], index) => {
    const entries = (chapter.Adhkar ?? [])
      .map((entry) => ({
        text: cleanText(String(entry.Text ?? '')),
        count: toCount(entry.Count),
        reference: cleanLine(String(entry.Reference ?? '')),
      }))
      .filter((entry) => entry.text.length > 0);
    return {
      id: `hisn-${index + 1}`,
      number: index + 1,
      title: cleanLine(title),
      audio: chapter.Audio?.trim() || null,
      entries,
    };
  })
  .filter((chapter) => chapter.entries.length > 0);

export const HISN_ENTRY_COUNT = HISN_CHAPTERS.reduce((sum, chapter) => sum + chapter.entries.length, 0);

/** Strip diacritics and unify letter shapes, so search ignores vocalisation. */
function normalise(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

/** One searchable string per chapter, built once instead of on every keystroke. */
const SEARCH_TEXT = new Map(
  HISN_CHAPTERS.map((chapter) => [
    chapter.id,
    normalise([chapter.title, ...chapter.entries.map((entry) => entry.text)].join(' ')),
  ]),
);

export function searchHisnChapters(query: string): HisnChapter[] {
  const needle = normalise(query);
  if (!needle) return HISN_CHAPTERS;
  return HISN_CHAPTERS.filter((chapter) => SEARCH_TEXT.get(chapter.id)?.includes(needle));
}

export function hisnChapter(id: string | undefined): HisnChapter | undefined {
  return id ? HISN_CHAPTERS.find((chapter) => chapter.id === id) : undefined;
}

/** The `dhikr_sessions` key for one invocation of a chapter. */
export function hisnEntryKey(chapter: HisnChapter, index: number): string {
  return `hisn_${chapter.number}_${index}`;
}

/** Resolve a saved session key back to its chapter and invocation for the log. */
export function hisnByDhikrId(
  key: string,
): { chapter: HisnChapter; index: number; entry: HisnEntry } | undefined {
  // Card keys carry the split part and, for the post-prayer chapter, the prayer.
  const match = /^hisn_(\d+)_(\d+)(?:_(\d+))?(?:@[a-z]+)?$/.exec(key);
  if (!match) return undefined;
  const chapter = HISN_CHAPTERS.find((item) => item.number === Number(match[1]));
  const index = Number(match[2]);
  const entry = chapter?.entries[index];
  return chapter && entry ? { chapter, index, entry } : undefined;
}

export type HisnProgress = { done: number; total: number; percent: number };

/** What the store keeps per dhikr; only the count is needed for progress. */
type SessionCounts = Record<string, { count: number } | undefined>;

export function hisnChapterProgress(chapter: HisnChapter, sessions: SessionCounts): HisnProgress {
  const done = chapter.entries.filter(
    (entry, index) => (sessions[hisnEntryKey(chapter, index)]?.count ?? 0) >= entry.count,
  ).length;
  const total = chapter.entries.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Progress across every invocation of the given chapters. */
export function hisnChaptersProgress(chapters: HisnChapter[], sessions: SessionCounts): HisnProgress {
  let done = 0;
  let total = 0;
  for (const chapter of chapters) {
    const progress = hisnChapterProgress(chapter, sessions);
    done += progress.done;
    total += progress.total;
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** The groups the adhkar tab exposes, each pointing at its Hisn chapters. */
export type HisnGroup = 'morning' | 'evening' | 'after' | 'sleep' | 'waking' | 'home' | 'mosque' | 'general';

export const HISN_GROUP_CHAPTERS: Record<HisnGroup, string[]> = {
  morning: ['hisn-27'],
  evening: ['hisn-28'],
  after: ['hisn-25'],
  // The tab labels this group "sleep and waking", so it holds both chapters.
  sleep: ['hisn-29', 'hisn-1'],
  waking: ['hisn-1'],
  home: ['hisn-11', 'hisn-10'],
  mosque: ['hisn-12', 'hisn-13', 'hisn-14'],
  general: ['hisn-130', 'hisn-131', 'hisn-132', 'hisn-133'],
};

export function hisnGroupChapters(group: string | undefined): HisnChapter[] {
  const ids = group ? HISN_GROUP_CHAPTERS[group as HisnGroup] : undefined;
  if (!ids) return [];
  return ids
    .map((id) => hisnChapter(id))
    .filter((chapter): chapter is HisnChapter => Boolean(chapter));
}
