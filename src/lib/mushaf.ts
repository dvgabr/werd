import rawQuran from '../data/quran.json';
import rawPages from '../data/quran-pages.json';
import rawWidths from '../data/quran-line-widths.json';
import { wordTajweedClasses } from './tajweed';

/** [text, page, juz, hizb-quarter] — exactly as shipped in src/data/quran.json. */
export type AyahTuple = [string, number, number, number];
export type Surah = {
  n: number;
  name: string;
  en: string;
  type: 'makki' | 'madani';
  b: string | null;
  ayahs: AyahTuple[];
};

export const SURAHS = (rawQuran as { surahs: Surah[] }).surahs;
export const TOTAL_PAGES = 604;

/** The basmala, taken verbatim from the first ayah of al-Fatiha in the same file. */
export const BASMALA = SURAHS[0].ayahs[0][0].replace(/^\uFEFF/, '').trim();

export type PageAyah = {
  surah: number;
  surahName: string;
  ayah: number;
  text: string;
  /** True when this ayah opens a surah, so the page can print a surah header. */
  surahStart: boolean;
};

export type MushafPage = {
  number: number;
  juz: number;
  ayahs: PageAyah[];
  surahs: number[];
};

let pages: MushafPage[] | null = null;

function build(): MushafPage[] {
  const out: MushafPage[] = [];
  for (let p = 1; p <= TOTAL_PAGES; p += 1) out.push({ number: p, juz: 1, ayahs: [], surahs: [] });
  SURAHS.forEach((surah) => {
    surah.ayahs.forEach((ayah, i) => {
      const [text, page, juz] = ayah;
      const target = out[page - 1];
      if (!target) return;
      target.juz = juz;
      target.ayahs.push({ surah: surah.n, surahName: surah.name, ayah: i + 1, text, surahStart: i === 0 });
      if (!target.surahs.includes(surah.n)) target.surahs.push(surah.n);
    });
  });
  return out;
}

export function pageOf(number: number): MushafPage {
  if (!pages) pages = build();
  const n = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(number) || 1));
  return pages[n - 1];
}

export function firstPageOfSurah(surahNumber: number): number {
  const surah = SURAHS.find((s) => s.n === surahNumber);
  return surah?.ayahs[0]?.[1] ?? 1;
}

export function firstPageOfJuz(juz: number): number {
  for (const surah of SURAHS) {
    for (const ayah of surah.ayahs) {
      if (ayah[2] === juz) return ayah[1];
    }
  }
  return 1;
}

export function surahNameOf(number: number, lang: 'ar' | 'en'): string {
  const surah = SURAHS.find((s) => s.n === number);
  return surah ? (lang === 'ar' ? surah.name : surah.en) : '';
}

/* --------------------------- 15-line mushaf layout --------------------------- */

type RawPage = {
  n: number;
  start: number[];
  lines: Record<string, { k: string; f: number; n: number }[]>;
  /** Widest line on the page, in em (multiples of the font size). */
  w?: number;
};
const LAYOUT = (rawPages as { pages: RawPage[] }).pages;
/** Measured width in em of each of the 15 lines, null for header/blank. */
const LINE_EM = (rawWidths as { pages: (number | null)[][] }).pages;

/** Widest line in the whole mushaf, in em; every page is sized from it so pages stay close in size. */
export const WIDEST_LINE_EM = 22.545;

const AR_DIGITS = ['\u0660', '\u0661', '\u0662', '\u0663', '\u0664', '\u0665', '\u0666', '\u0667', '\u0668', '\u0669'];

/** Arabic-Indic digits, used inside the mushaf page only. */
export function arabicDigits(value: number | string): string {
  return String(value)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? AR_DIGITS[Number(ch)] : ch))
    .join('');
}

const JUZ_NAMES = [
  'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر', 'السادس عشر', 'السابع عشر',
  'الثامن عشر', 'التاسع عشر', 'العشرون', 'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون',
  'الرابع والعشرون', 'الخامس والعشرون', 'السادس والعشرون', 'السابع والعشرون', 'الثامن والعشرون',
  'التاسع والعشرون', 'الثلاثون',
];

export function juzNameAr(juz: number): string {
  const name = JUZ_NAMES[Math.max(1, Math.min(30, juz)) - 1] ?? '';
  return `الجزء ${name}`;
}

/** Hizb number of each page, and whether that page opens the hizb. */
let hizbIndex: { hizb: number; starts: boolean }[] | null = null;

function buildHizb(): { hizb: number; starts: boolean }[] {
  const hizbStartPage = new Map<number, number>();
  const pageHizb: number[] = new Array(TOTAL_PAGES + 1).fill(0);
  let prevQuarter = -1;
  SURAHS.forEach((surah) => {
    surah.ayahs.forEach((ayah) => {
      const [, page, , quarter] = ayah;
      if (quarter !== prevQuarter) {
        if ((quarter - 1) % 4 === 0) {
          const hizb = Math.ceil(quarter / 4);
          if (!hizbStartPage.has(hizb)) hizbStartPage.set(hizb, page);
        }
        prevQuarter = quarter;
      }
      if (page <= TOTAL_PAGES && !pageHizb[page]) pageHizb[page] = Math.ceil(quarter / 4);
    });
  });
  const out: { hizb: number; starts: boolean }[] = [];
  for (let p = 1; p <= TOTAL_PAGES; p += 1) {
    const hizb = pageHizb[p] || 1;
    out.push({ hizb, starts: hizbStartPage.get(hizb) === p });
  }
  return out;
}

export function hizbOfPage(page: number): { hizb: number; starts: boolean } {
  if (!hizbIndex) hizbIndex = buildHizb();
  const n = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(page) || 1));
  return hizbIndex[n - 1];
}

export function pageLineEm(number: number): (number | null)[] {
  const n = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(number) || 1));
  return LINE_EM[n - 1] ?? [];
}

/** The widest line on the page in em, as reported by the bundled layout data. */
export function pageDataWidth(number: number): number {
  const n = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(number) || 1));
  return LAYOUT[n - 1]?.w ?? WIDEST_LINE_EM;
}

/** The widest line on the page in em, from the measured line widths. */
export function pageMaxEm(number: number): number {
  const widths = pageLineEm(number).filter((w): w is number => typeof w === 'number' && w > 0);
  return widths.length ? Math.max(...widths) : WIDEST_LINE_EM;
}

export type MushafWord = {
  text: string;
  /** The ayah this word belongs to, so the page can colour it and mark its end. */
  surah: number;
  ayah: number;
  /** 1-based word index inside the ayah. */
  word: number;
  /** One tajweed class code per character, or an empty string. */
  tajweed: string;
  ayahEnd: number | null;
};

export type MushafLine =
  | { kind: 'band'; surah: number }
  | { kind: 'basmala' }
  | { kind: 'text'; words: MushafWord[] }
  | { kind: 'blank' };

const wordCache = new Map<string, string[]>();

function wordsOf(key: string): string[] {
  const hit = wordCache.get(key);
  if (hit) return hit;
  const [surahNo, ayahNo] = key.split(':').map(Number);
  const surah = SURAHS.find((s) => s.n === surahNo);
  const text = surah?.ayahs[ayahNo - 1]?.[0] ?? '';
  const words = text.split(/\s+/).filter(Boolean);
  wordCache.set(key, words);
  return words;
}

/**
 * Where the surah bands and basmalas sit on a page.
 *
 * The printed mushaf gives a surah that starts on a page two lines above its first
 * verse: the name band on L-2 and the basmala on L-1. at-Tawbah has no basmala, so
 * its band sits on L-1. When the first verse is on line 2 the basmala takes line 1
 * and the band is printed on line 15 of the page before. Al-Fatiha needs neither:
 * its basmala is verse 1:1, real text.
 */
function firstLineOfSurahOnPage(pageNumber: number, surah: number): number {
  const page = LAYOUT[pageNumber - 1];
  if (!page) return 0;
  const keys = Object.keys(page.lines).map(Number).sort((a, b) => a - b);
  for (const line of keys) {
    for (const seg of page.lines[String(line)]) {
      if (seg.k.split(':')[0] === String(surah)) return line;
    }
  }
  return 0;
}

function decorationsFor(pageNumber: number): Map<number, { band?: number; basmala?: number }> {
  const marks = new Map<number, { band?: number; basmala?: number }>();
  const put = (line: number, patch: { band?: number; basmala?: number }) => {
    if (line < 1 || line > 15) return;
    marks.set(line, { ...(marks.get(line) ?? {}), ...patch });
  };
  const page = LAYOUT[pageNumber - 1];
  for (const surah of page.start) {
    if (surah === 1) {
      // Al-Fatiha has no drawn basmala (1:1 is real text); its band opens page 1.
      if (pageNumber === 1) put(1, { band: 1 });
      continue;
    }
    const firstLine = firstLineOfSurahOnPage(pageNumber, surah);
    if (firstLine <= 0) continue;
    if (surah === 9) {
      put(firstLine - 1, { band: surah });
      continue;
    }
    if (firstLine >= 3) {
      put(firstLine - 2, { band: surah });
      put(firstLine - 1, { basmala: surah });
      continue;
    }
    put(1, { basmala: surah });
  }
  // A surah whose first verse is on line 2 of the next page closes this page with its band.
  const next = LAYOUT[pageNumber];
  if (next) {
    for (const surah of next.start) {
      if (surah === 1 || surah === 9) continue;
      if (firstLineOfSurahOnPage(pageNumber + 1, surah) === 2) put(15, { band: surah });
    }
  }
  return marks;
}

/**
 * The printed page: 15 lines, taken from the bundled page layout and mapped onto
 * the exact words of quran.json. Nothing here rewrites the text, it only decides
 * which word sits on which line.
 */
const layoutCache = new Map<number, MushafLine[]>();

export function pageLayout(number: number): MushafLine[] {
  const n = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(number) || 1));
  const cached = layoutCache.get(n);
  if (cached) return cached;
  const page = LAYOUT[n - 1];
  const marks = decorationsFor(n);
  const out: MushafLine[] = [];
  for (let i = 1; i <= 15; i += 1) {
    const segments = page.lines[String(i)];
    const hasText = !!segments && segments.length > 0;
    const mark = marks.get(i);
    if (!hasText) {
      if (mark?.band) {
        out.push({ kind: 'band', surah: mark.band });
      } else if (mark?.basmala) {
        out.push({ kind: 'basmala' });
      } else {
        out.push({ kind: 'blank' });
      }
      continue;
    }
    const words: MushafWord[] = [];
    segments.forEach((seg) => {
      const all = wordsOf(seg.k);
      const [surah, ayah] = seg.k.split(':').map(Number);
      // `f` in the layout data is 1-based, so the first token of a segment is f - 1.
      const start = Math.max(0, seg.f - 1);
      const slice = all.slice(start, start + seg.n);
      const endsAyah = start + seg.n >= all.length;
      slice.forEach((w, idx) => {
        const last = idx === slice.length - 1;
        const word = start + idx + 1;
        words.push({
          text: w,
          surah,
          ayah,
          word,
          tajweed: wordTajweedClasses(surah, ayah, word),
          ayahEnd: last && endsAyah ? ayah : null,
        });
      });
    });
    out.push({ kind: 'text', words });
  }
  layoutCache.set(n, out);
  return out;
}

