import type { PrayerKey } from '../types';

/**
 * Invocations the bundled book prints as one paragraph but that are separate
 * adhkar. Each split names the exact separator text the book uses between the
 * parts, so the parts rejoin to the source string: nothing is reworded, added
 * or reordered, and `splitHisnEntry` falls back to the whole invocation when a
 * separator is not found.
 */
export type HisnSplit = {
  /** 0-based index of the invocation inside the chapter. */
  entry: number;
  /** The book's own separator between part i and part i + 1, in order. */
  boundaries: string[];
  /** Repeat count for each part, taken from the book's own wording. */
  counts: number[];
  /**
   * The plain name of each part, shown as the card's heading. The part text
   * itself stays an exact slice of the book, so the recited wording is never
   * rewritten; this only names the card.
   */
  titles?: string[];
};

/**
 * Chapter id -> invocations to split.
 *
 * hisn-25 (after the salaam) prints "سبحان الله، والحمد لله، والله أكبر (ثلاثًا
 * وثلاثين مرة) / لا إله إلا الله… (مرة واحدة)" as one paragraph, and prints the
 * three Quls as one paragraph. hisn-28 (evening) prints the three Quls as one
 * paragraph, while hisn-27 (morning) already prints them separately.
 */
export const HISN_SPLITS: Record<string, HisnSplit[]> = {
  'hisn-25': [
    {
      entry: 3,
      boundaries: ['، ', '، ', '\n'],
      counts: [33, 33, 33, 1],
      titles: ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله وحده لا شريك له'],
    },
    { entry: 4, boundaries: ['\n\n', '\n\n'], counts: [1, 1, 1] },
  ],
  'hisn-28': [{ entry: 2, boundaries: ['\n\n', '\n\n'], counts: [3, 3, 3] }],
};

/**
 * Invocations the book itself ties to particular prayers, quoted from the
 * invocation's own closing line. With a prayer selected, the other prayers do
 * not see them.
 */
export const HISN_PRAYER_SCOPE: Record<string, { entry: number; prayers: PrayerKey[] }[]> = {
  'hisn-25': [
    // "(بَعْدَ صَلَاةِ المَغْرِبِ وَالصُّبْحِ)"
    { entry: 6, prayers: ['maghrib', 'fajr'] },
    // "(بَعْدَ السَّلَامِ مِنْ صَلَاةِ الفَجْرِ)"
    { entry: 7, prayers: ['fajr'] },
  ],
};

/**
 * Counts that depend on the prayer being recorded. The book prints one recital
 * of the three Quls after every prayer; three after Fajr and Maghrib follows
 * the practice narrated in Abu Dawud 2/86 and an-Nasa'i 3/68, which the book
 * cites for the same three surahs in the morning and evening chapters.
 */
export const HISN_PRAYER_COUNTS: Record<
  string,
  { entry: number; counts: Partial<Record<PrayerKey, number>> }[]
> = {
  'hisn-25': [{ entry: 4, counts: { fajr: 3, maghrib: 3 } }],
};
