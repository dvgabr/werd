import rawQuran from '../data/quran.json';
import { AVAILABLE, type Provider } from './types';
import { arabicIncludes, normalizeArabic } from '../lib/arabic';

export type Ayah = [string, number, number, number];
export type Surah = { n: number; name: string; en: string; type: 'makki' | 'madani'; b: string | null; ayahs: Ayah[] };

const SURAHS = (rawQuran as { surahs: Surah[] }).surahs;

export type QuranContent = {
  surahs: Surah[];
  surah(n: number): Surah | null;
  ayah(surah: number, ayah: number): { text: string; page: number; juz: number; hizbQuarter: number } | null;
  search(query: string): Surah[];
  searchAyahs(query: string, limit?: number): AyahMatch[];
};

export type AyahMatch = { surah: number; surahName: string; ayah: number; text: string; page: number };

/**
 * The Uthmani text exactly as bundled. Nothing in this module edits, joins or
 * reorders a verse: it only reads the file.
 */
export const quranProvider: Provider<Surah> & QuranContent = {
  source: {
    id: 'quran-uthmani',
    nameAr: 'المصحف العثماني',
    nameEn: 'Uthmani Quran',
    attribution:
      'نص مصحف المدينة (خط حفص العثماني) من ملف qpc-hafs المضمّن في src/data/quran.json، كما ورد دون تعديل، وأرقام الآيات من الملف نفسه',
    version: '2',
  },
  availability: AVAILABLE,
  all: () => SURAHS,
  surahs: SURAHS,
  surah(n) {
    if (!Number.isInteger(n) || n < 1 || n > SURAHS.length) return null;
    return SURAHS[n - 1] ?? null;
  },
  ayah(surah, ayah) {
    const s = this.surah(surah);
    if (!s) return null;
    const row = s.ayahs[ayah - 1];
    if (!row) return null;
    return { text: row[0], page: row[1], juz: row[2], hizbQuarter: row[3] };
  },
  search(query) {
    const q = query.trim();
    if (!q) return SURAHS;
    const lower = q.toLowerCase();
    return SURAHS.filter(
      (s) => arabicIncludes(s.name, q) || arabicIncludes(surahDisplayName(s.name), q) || String(s.n) === q || s.en.toLowerCase().includes(lower),
    );
  },
  /**
   * Text search inside the verses themselves. Both sides are normalised (see
   * lib/arabic), so a word typed without diacritics still matches the Uthmani
   * text. Nothing is generated: a match is always a verse that is bundled.
   */
  searchAyahs(query, limit = 40) {
    const q = query.trim();
    if (normalizeArabic(q).length < 2) return [];
    const out: AyahMatch[] = [];
    for (const surah of SURAHS) {
      for (let i = 0; i < surah.ayahs.length; i += 1) {
        if (arabicIncludes(surah.ayahs[i][0], q)) {
          out.push({ surah: surah.n, surahName: surahDisplayName(surah.name), ayah: i + 1, text: surah.ayahs[i][0], page: surah.ayahs[i][1] });
          if (out.length >= limit) return out;
        }
      }
    }
    return out;
  },
};

/**
 * The surah name as a reader expects to see it in a list («الفاتحة», «البقرة»).
 *
 * The bundled text keeps the Uthmani spelling with its case endings, which is
 * right inside the mushaf and wrong in a menu. Only the display name is derived:
 * the verses themselves are never touched.
 */
const TASHKEEL = /[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g;
const ALEF_WASLA = /\u0671/g;

export function surahDisplayName(name: string): string {
  return name.replace(TASHKEEL, '').replace(ALEF_WASLA, 'ا').trim();
}

export function surahLabel(n: number): string {
  const surah = SURAHS[n - 1];
  return surah ? surahDisplayName(surah.name) : '';
}
