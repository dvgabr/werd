import type { QuranRecord, Settings } from '../types';

export type QuranUnit = 'pages' | 'verses' | 'minutes';

export const QURAN_UNIT_LABEL: Record<QuranUnit, { ar: string; en: string }> = {
  pages: { ar: 'صفحة', en: 'pages' },
  verses: { ar: 'آية', en: 'verses' },
  minutes: { ar: 'دقيقة', en: 'min' },
};

export function unitLabel(unit: QuranUnit, lang: 'ar' | 'en'): string {
  return QURAN_UNIT_LABEL[unit][lang];
}

/** Today's wird measured in the unit the user picked in settings. */
export function wirdValue(records: QuranRecord[], date: string, unit: QuranUnit): number {
  const today = records.filter((r) => r.date === date);
  if (unit === 'verses') return today.reduce((sum, r) => sum + Math.max(1, r.ayahEnd - r.ayahStart + 1), 0);
  if (unit === 'minutes') return today.reduce((sum, r) => sum + r.minutes, 0);
  return Math.round(today.reduce((sum, r) => sum + r.pages, 0) * 10) / 10;
}

export function wirdGoal(settings: Settings): number {
  return Math.max(1, settings.quranGoal);
}
