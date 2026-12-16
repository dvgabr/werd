/**
 * Arabic typefaces the user can pick. Every file is bundled from Google Fonts
 * and licensed under the SIL Open Font License 1.1; the source and license of
 * each one is recorded in FONTS.md at the project root.
 */
export type FontKey = 'plex' | 'cairo' | 'amiri' | 'aref';
export type QuranFontKey = 'hafs' | 'amiriQuran';

export type FontOption = {
  key: FontKey;
  labelKey: string;
  regular: string;
  medium: string;
  semibold: string;
  license: 'OFL-1.1';
  source: string;
};

export const FONT_OPTIONS: FontOption[] = [
  {
    key: 'plex',
    labelKey: 'fonts.plex',
    regular: 'PlexRegular',
    medium: 'PlexMedium',
    semibold: 'PlexSemiBold',
    license: 'OFL-1.1',
    source: 'IBM Plex Sans Arabic (IBM)',
  },
  {
    key: 'cairo',
    labelKey: 'fonts.cairo',
    regular: 'Cairo',
    medium: 'Cairo',
    semibold: 'Cairo',
    license: 'OFL-1.1',
    source: 'Cairo (Google Fonts)',
  },
  {
    key: 'amiri',
    labelKey: 'fonts.amiri',
    regular: 'AmiriText',
    medium: 'AmiriTextBold',
    semibold: 'AmiriTextBold',
    license: 'OFL-1.1',
    source: 'Amiri (aliftype)',
  },
  {
    key: 'aref',
    labelKey: 'fonts.aref',
    regular: 'ArefRuqaa',
    medium: 'ArefRuqaa',
    semibold: 'ArefRuqaaBold',
    license: 'OFL-1.1',
    source: 'Aref Ruqaa (Google Fonts)',
  },
];

export const QURAN_FONT_OPTIONS: { key: QuranFontKey; labelKey: string; family: string; source: string }[] = [
  { key: 'hafs', labelKey: 'fonts.quranHafs', family: 'Hafs', source: 'KFGQPC Uthmanic Hafs (bundled with the app)' },
  { key: 'amiriQuran', labelKey: 'fonts.quranAmiri', family: 'AmiriQuran', source: 'Amiri Quran (aliftype)' },
];

export const DEFAULT_FONT: FontKey = 'cairo';
export const DEFAULT_QURAN_FONT: QuranFontKey = 'hafs';

export function fontOption(key: FontKey | undefined): FontOption {
  return FONT_OPTIONS.find((option) => option.key === key) ?? FONT_OPTIONS[0];
}

/** The family name for a weight inside the chosen typeface. */
export function fontFamilyFor(key: FontKey | undefined, weight: 'regular' | 'medium' | 'semibold'): string {
  const option = fontOption(key);
  return weight === 'semibold' ? option.semibold : weight === 'medium' ? option.medium : option.regular;
}

export function quranFamily(key: QuranFontKey | undefined): string {
  return QURAN_FONT_OPTIONS.find((option) => option.key === key)?.family ?? 'Hafs';
}
