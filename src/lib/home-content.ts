import type { HadithEdition } from './hadith-parse';
import { chaptersOf } from './hadith-progress';

/**
 * What the Home screen shows as today's hadith and today's tafsir.
 *
 * Both come from what he actually has: the hadith from any downloaded book, the
 * tafsir from any downloaded tafsir source. The pick is a function of the day
 * number alone, so the same day always shows the same text even when the set of
 * downloads changes in between, and the id it carries is the id the reader
 * stores progress under.
 */
export type HomeHadith = {
  /** The id the reader and the stored reads use. */
  id: string;
  /** The book's own title, so the card says where the text is from. */
  book: string;
  source: string;
  text: string;
  editionId: string;
  number: number;
  chapterIndex: number;
  rowIndex: number;
  href: string;
};

export type HomeTafsir = {
  id: string;
  sourceId: string;
  sourceName: string;
  surah: number;
  ayah: number;
  /** The ayah itself, so the sheet shows the verse above its tafsir. */
  ayahText: string;
  text: string;
  href: string;
};

/** The one item of a list that belongs to this day, or null when the list is empty. */
export function pickByDay<T>(list: readonly T[], dayIndex: number): T | null {
  if (list.length === 0) return null;
  const at = ((dayIndex % list.length) + list.length) % list.length;
  return list[at] ?? null;
}

/**
 * One hadith of a downloaded book. The Nawawi book keeps the ids the app has
 * always used (`nawawi-<number>`) so saved reads and bookmarks stay attached;
 * every other book uses its edition id and the hadith's number in the book.
 */
export function hadithOfEdition(
  edition: HadithEdition,
  dayIndex: number,
  bookTitle: string,
): HomeHadith | null {
  const chapters = chaptersOf(edition);
  const total = chapters.reduce((sum, chapter) => sum + chapter.rows.length, 0);
  if (total === 0) return null;
  const wanted = ((dayIndex % total) + total) % total;

  let seen = 0;
  for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex += 1) {
    const rows = chapters[chapterIndex].rows;
    if (wanted < seen + rows.length) {
      const rowIndex = wanted - seen;
      const row = rows[rowIndex];
      const book = bookTitle || edition.name;
      return {
        id: edition.id === 'book-nawawi40' ? `nawawi-${row.number}` : `${edition.id}:${row.number}`,
        book,
        source: `${book} ${row.number}`,
        text: row.text,
        editionId: edition.id,
        number: row.number,
        chapterIndex,
        rowIndex,
        href: `/hadith/book/${edition.id}`,
      };
    }
    seen += rows.length;
  }
  return null;
}

/** The ayah whose tafsir the Home card shows today, in mushaf order. */
export function tafsirAyahOf(
  dayIndex: number,
  surahs: readonly { n: number; ayahs: readonly unknown[] }[],
): { surah: number; ayah: number } | null {
  const surah = pickByDay(surahs, dayIndex);
  if (!surah || surah.ayahs.length === 0) return null;
  const ayah = 1 + (((dayIndex % surah.ayahs.length) + surah.ayahs.length) % surah.ayahs.length);
  return { surah: surah.n, ayah };
}
