import table from '../data/hijri.json';
import { num } from './format';

export const HIJRI_MONTHS_AR = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
];

export const HIJRI_MONTHS_EN = [
  'Muharram', 'Safar', "Rabi' I", "Rabi' II", 'Jumada I', 'Jumada II',
  'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhul Qa'dah", 'Dhul Hijjah',
];

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Row = [string, number, number];
const starts = (table as { starts: Row[] }).starts;

export type HijriDate = { year: number; month: number; day: number };

function atMidnight(d: Date): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

/** Umm al-Qura month starts, bundled so it works offline on Hermes. */
export function toHijri(date: Date, offsetDays = 0): HijriDate {
  const d = atMidnight(new Date(date.getTime() + offsetDays * 86400000));
  let found: Row | null = null;
  for (const row of starts) {
    const t = new Date(`${row[0]}T00:00:00`).getTime();
    if (t <= d) found = row;
    else break;
  }
  if (!found) {
    const first = starts[0];
    return { year: first[1], month: first[2], day: 1 };
  }
  const startMs = new Date(`${found[0]}T00:00:00`).getTime();
  const day = Math.floor((d - startMs) / 86400000) + 1;
  return { year: found[1], month: found[2], day };
}

/** The Gregorian day a Hijri date falls on, read from the same bundled table. */
export function fromHijri(target: HijriDate): Date | null {
  const row = starts.find((r) => r[1] === target.year && r[2] === target.month);
  if (!row) return null;
  const date = new Date(`${row[0]}T00:00:00`);
  date.setDate(date.getDate() + (target.day - 1));
  date.setHours(0, 0, 0, 0);
  return date;
}

export function hijriMonthName(month: number, lang: 'ar' | 'en'): string {
  return (lang === 'ar' ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN)[month - 1] ?? '';
}

/**
 * One Hijri date string for the whole app, e.g. «٢٨ جمادى الآخرة ١٤٤٨ هـ».
 * Every screen goes through toHijri + this, so no screen can disagree with another.
 */
export function hijriLabel(date: Date, lang: 'ar' | 'en', offsetDays = 0): string {
  const h = toHijri(date, offsetDays);
  return `${num(h.day, lang)} ${hijriMonthName(h.month, lang)} ${num(h.year, lang)} هـ`;
}

/**
 * First day of a Hijri year, found by walking from the arithmetic estimate so it
 * uses the same bundled Umm al-Qura table as the rest of the app.
 */
export function hijriYearStart(hijriYear: number, offsetDays = 0): Date {
  const estimate = new Date(622, 6, 16 + Math.round((hijriYear - 1) * 354.367));
  estimate.setHours(12, 0, 0, 0);
  const d = new Date(estimate);
  d.setDate(d.getDate() - 45);
  for (let i = 0; i < 120; i += 1) {
    const h = toHijri(d, offsetDays);
    if (h.year === hijriYear && h.month === 1 && h.day === 1) return new Date(d);
    d.setDate(d.getDate() + 1);
  }
  return estimate;
}

export function weekdayName(date: Date, lang: 'ar' | 'en'): string {
  return (lang === 'ar' ? WEEKDAYS_AR : WEEKDAYS_EN)[date.getDay()];
}

/**
 * Gregorian month names are bundled instead of going through
 * `toLocaleDateString`/`Intl.DateTimeFormat`: on Hermes those throw for locales
 * the runtime does not carry, which took whole screens down on Android.
 */
const GREGORIAN_MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
const GREGORIAN_MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function gregorianMonthName(date: Date, lang: 'ar' | 'en'): string {
  return (lang === 'ar' ? GREGORIAN_MONTHS_AR : GREGORIAN_MONTHS_EN)[date.getMonth()] ?? '';
}

export function weekdayShort(date: Date, lang: 'ar' | 'en'): string {
  return weekdayName(date, lang).slice(0, lang === 'ar' ? 20 : 3);
}

export function gregorianLabel(date: Date, lang: 'ar' | 'en'): string {
  return `${date.getDate()} ${gregorianMonthName(date, lang)} ${date.getFullYear()}`;
}

/** "ديسمبر 2026" / "December 2026" without touching Intl. */
export function monthYearLabel(date: Date, lang: 'ar' | 'en'): string {
  return `${gregorianMonthName(date, lang)} ${date.getFullYear()}`;
}

/** "الجمعة 11 ديسمبر" / "Friday 11 December". */
export function dayMonthLabel(date: Date, lang: 'ar' | 'en'): string {
  return `${weekdayName(date, lang)} ${date.getDate()} ${gregorianMonthName(date, lang)}`;
}
