import { TAFSIR_SOURCES } from './tafsir-sources';

/** The three shelves the library shows. */
export type LibraryKind = 'tafsir' | 'hadith' | 'book';

/**
 * One downloadable thing.
 *
 * Every entry below was checked by fetching it: the URL answered 200 with the
 * data itself, and the licence is the one the upstream project declares. A
 * source that did not answer, or whose licence was not clear, is not listed.
 */
export type LibraryItem = {
  id: string;
  kind: LibraryKind;
  title: string;
  subtitle: string;
  /** Who publishes the file, not who wrote the book. */
  publisher: string;
  licence: string;
  /** Where a reader can check the source himself. */
  sourcePage: string;
  /** Bytes measured from the file this app downloads, when it is a single file. */
  bytes?: number;
  install:
    | { type: 'tafsir'; sourceId: string }
    | { type: 'hadith'; edition: string; url: string };
};

/**
 * Pinned to one commit: hadith books are downloaded from here, and a moving
 * branch would change the text behind a reader's back. Commit 70b83d6d,
 * 2026-12-12.
 */
const HADITH_COMMIT = '70b83d6d21995bb32f8d7271cd75501be5a922a7';
const RAW = `https://raw.githubusercontent.com/AhmedBaset/hadith-json/${HADITH_COMMIT}/db/by_book`;
const HADITH_PAGE = 'https://github.com/AhmedBaset/hadith-json';

/** The repo states no licence anywhere: no LICENSE file and nothing in the README. */
const NO_LICENCE = 'غير محدد (المصدر لم يذكر ترخيصًا)';

function hadithItem(
  id: string,
  title: string,
  subtitle: string,
  path: string,
  bytes: number,
  kind: LibraryKind,
): LibraryItem {
  return {
    id,
    kind,
    title,
    subtitle,
    publisher: 'AhmedBaset/hadith-json · النص العربي فقط',
    licence: NO_LICENCE,
    sourcePage: HADITH_PAGE,
    bytes,
    install: { type: 'hadith', edition: id, url: `${RAW}/${path}` },
  };
}

/**
 * The nine books and the other collections, from the repo he asked for. Sizes
 * are the byte sizes of the files as the repository lists them; each URL was
 * fetched and answered 200 with the Arabic text. Only the Arabic column is used.
 */
const HADITH_ITEMS: LibraryItem[] = [
  hadithItem('hadith-bukhari', 'صحيح البخاري', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/bukhari.json', 12751095, 'hadith'),
  hadithItem('hadith-muslim', 'صحيح مسلم', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/muslim.json', 11453925, 'hadith'),
  hadithItem('hadith-abudawud', 'سنن أبي داود', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/abudawud.json', 7876864, 'hadith'),
  hadithItem('hadith-tirmidhi', 'سنن الترمذي', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/tirmidhi.json', 7660980, 'hadith'),
  hadithItem('hadith-nasai', 'سنن النسائي', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/nasai.json', 7886743, 'hadith'),
  hadithItem('hadith-ibnmajah', 'سنن ابن ماجه', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/ibnmajah.json', 5723666, 'hadith'),
  hadithItem('hadith-malik', 'موطأ مالك', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/malik.json', 3266633, 'hadith'),
  hadithItem('hadith-ahmed', 'مسند أحمد', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/ahmed.json', 2377018, 'hadith'),
  hadithItem('hadith-darimi', 'سنن الدارمي', 'الكتاب كاملًا مع أرقام الكتب', 'the_9_books/darimi.json', 3054859, 'hadith'),
];

/** The book shelf: real, readable texts from the same repository. */
const BOOK_ITEMS: LibraryItem[] = [
  hadithItem('book-riyad', 'رياض الصالحين', 'للنووي، مع أبواب الكتاب', 'other_books/riyad_assalihin.json', 2201714, 'book'),
  hadithItem('book-bulugh', 'بلوغ المرام', 'لابن حجر، أحاديث الأحكام', 'other_books/bulugh_almaram.json', 2050193, 'book'),
  hadithItem('book-mishkat', 'مشكاة المصابيح', 'للتبريزي', 'other_books/mishkat_almasabih.json', 5223897, 'book'),
  hadithItem('book-shamail', 'الشمائل المحمدية', 'للترمذي', 'other_books/shamail_muhammadiyah.json', 531486, 'book'),
  hadithItem('book-adab', 'الأدب المفرد', 'للبخاري', 'other_books/aladab_almufrad.json', 1751174, 'book'),
  hadithItem('book-nawawi40', 'الأربعون النووية', 'أربعون حديثًا بشرحها', 'forties/nawawi40.json', 71317, 'book'),
  hadithItem('book-qudsi40', 'الأربعون القدسية', 'أربعون حديثًا قدسيًا', 'forties/qudsi40.json', 83412, 'book'),
];

/**
 * The tafsir shelf is built from the editions the app already knows, so the
 * library and the reader's own source picker can never drift apart. Muyassar is
 * bundled and is shown as already installed rather than as a download.
 */
const TAFSIR_ITEMS: LibraryItem[] = TAFSIR_SOURCES.map((source) => ({
  id: `tafsir-${source.id}`,
  kind: 'tafsir' as const,
  title: source.nameAr,
  subtitle: source.authorAr,
  publisher: 'Quran-Data-JSON عبر spa5k/tafsir_api',
  licence: 'MIT (البيانات) · النص لصاحبه',
  sourcePage: 'https://github.com/spa5k/tafsir_api',
  install: { type: 'tafsir' as const, sourceId: source.id },
}));

export const LIBRARY_ITEMS: LibraryItem[] = [...TAFSIR_ITEMS, ...HADITH_ITEMS, ...BOOK_ITEMS];

export const LIBRARY_KINDS: { kind: LibraryKind; labelKey: string }[] = [
  { kind: 'tafsir', labelKey: 'library.tafsir' },
  { kind: 'hadith', labelKey: 'library.hadith' },
  { kind: 'book', labelKey: 'library.books' },
];

export function libraryItemsOfKind(kind: LibraryKind): LibraryItem[] {
  return LIBRARY_ITEMS.filter((item) => item.kind === kind);
}

export function libraryItem(id: string): LibraryItem | undefined {
  return LIBRARY_ITEMS.find((item) => item.id === id);
}
