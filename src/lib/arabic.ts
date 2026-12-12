/**
 * Arabic search normalisation: Quran text carries full diacritics, users type
 * without them, so both sides are folded before comparing.
 */
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabic(input: string): string {
  return input
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export function arabicIncludes(haystack: string, needle: string): boolean {
  const h = normalizeArabic(haystack);
  const n = normalizeArabic(needle);
  return n.length > 0 && h.includes(n);
}
