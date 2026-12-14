import type { HadithEdition } from './hadith-data';

/**
 * How far a book has been read.
 *
 * Progress is what he actually opened: the numbers of the hadith he has shown
 * on screen, kept as a set so opening the same one twice does not count twice.
 * Installing a book counts for nothing. `section` and `index` are where he
 * stopped, so reopening the book lands on the same hadith.
 */
export type HadithPosition = {
  opened: number[];
  section: number;
  index: number;
};

export const EMPTY_POSITION: HadithPosition = { opened: [], section: 0, index: 0 };

export type HadithChapter = { name: string; rows: HadithEdition['hadiths']; index?: number };

/** The book cut into its chapters (أبواب), in the order the book lists them. */
export function chaptersOf(edition: HadithEdition): HadithChapter[] {
  const order: string[] = [];
  const byName = new Map<string, HadithEdition['hadiths']>();
  for (const row of edition.hadiths) {
    // A book whose payload carries chapter ids but no chapter names still has
    // chapters: they are numbered instead of silently collapsing into one.
    const key = row.section || (row.chapterId ? `#${row.chapterId}` : '');
    if (!byName.has(key)) {
      byName.set(key, []);
      order.push(key);
    }
    byName.get(key)!.push(row);
  }
  return order.map((key, index) => ({
    name: key.startsWith('#') || key === '' ? '' : key,
    rows: byName.get(key) ?? [],
    index,
  }));
}

/** A percentage from hadith actually opened, never from the download. */
export function readingPercent(edition: HadithEdition | null, position: HadithPosition | undefined): number {
  const total = edition?.hadiths.length ?? 0;
  if (!total) return 0;
  const opened = new Set(position?.opened ?? []);
  let counted = 0;
  for (const row of edition!.hadiths) if (opened.has(row.number)) counted += 1;
  return Math.min(100, Math.round((counted / total) * 100));
}

/** Adds the hadith just read, and remembers where it was. */
export function markRead(position: HadithPosition | undefined, section: number, index: number, number: number): HadithPosition {
  const base = position ?? EMPTY_POSITION;
  const opened = base.opened.includes(number) ? base.opened : [...base.opened, number];
  return { opened, section, index };
}

/** Keeps a stored position inside a book that may have changed shape. */
export function clampPosition(
  position: HadithPosition | undefined,
  chapters: HadithChapter[],
): { section: number; index: number } {
  const section = Math.min(Math.max(0, position?.section ?? 0), Math.max(0, chapters.length - 1));
  const rows = chapters[section]?.rows.length ?? 0;
  const index = Math.min(Math.max(0, position?.index ?? 0), Math.max(0, rows - 1));
  return { section, index };
}
