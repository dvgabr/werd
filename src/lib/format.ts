const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function ar(input: number | string): string {
  return String(input).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
}

/** Local calendar date key, e.g. 2026-12-11. Uses local time so a day is a day. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 86400000);
}

export function minutesUntil(target: Date, from: Date = new Date()): number {
  return Math.round((target.getTime() - from.getTime()) / 60000);
}

/** Isolates digits inside Arabic text so the bidi engine does not reorder them. */
export function ltr(s: string): string {
  return `\u202A${s}\u202C`;
}

export function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Clock times always use Latin digits, in both languages. The Arabic-Indic five
 * (٥) is drawn as a circle and reads as a zero at UI sizes ("٥:٠٨" reads 0:08),
 * so the whole interface uses Latin numerals, in both languages.
 */
export function clock(d: Date, lang: 'ar' | 'en' = 'ar'): string {
  const h = d.getHours();
  const m = d.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(m).padStart(2, '0');
  if (lang === 'ar') {
    const suffix = h < 12 ? 'ص' : 'م';
    return `${ltr(`${h12}:${mm}`)} ${suffix}`;
  }
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h12}:${mm} ${suffix}`;
}

export function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

/**
 * A remaining time as minutes and seconds together (`23:45`), with the hours
 * added only when they exist (`1:23:45`). Negative time reads as zero.
 */
export function countdownClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${minutes}:${ss}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function num(n: number, _lang: 'ar' | 'en'): string {
  // Latin digits in both languages, same reason as clock() and percentLabel().
  return String(n);
}

export function percentLabel(value: number, _lang: 'ar' | 'en'): string {
  // Latin digits in both languages: the Arabic-Indic ٠/٥ read as a dot/circle at UI size.
  return `${Math.round(value)}%`;
}

export function latinDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

/**
 * The day an instant falls on in the device's own timezone, as a day key. Stored
 * timestamps are UTC instants, and slicing the string would answer in UTC: a
 * review due at 22:30 UTC is already the next day in Cairo.
 */
export function dayKeyOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return dayKey(date);
}

/** "الأربعاء ١٦ ديسمبر" — the weekday and the date, never a clock time. */
export function dayWithName(key: string, lang: 'ar' | 'en' = 'ar'): string {
  if (!key) return '';
  const date = fromKey(key);
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  try {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(date);
    return `${weekday} ${dayLabel(key, lang)}`;
  } catch {
    return dayLabel(key, lang);
  }
}

/** A stored instant as the reader sees it: day name and date, no time. */
export function instantDayLabel(iso: string | null | undefined, lang: 'ar' | 'en' = 'ar'): string {
  return dayWithName(dayKeyOf(iso), lang);
}

/** "6 December" style day label; Latin digits, so it never reads as a date code. */
export function dayLabel(key: string, lang: 'ar' | 'en' = 'ar'): string {
  const date = fromKey(key);
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(date);
  } catch {
    return key;
  }
}

/** A period as the user reads it: same day once, otherwise a start–end pair. */
export function rangeLabel(fromKeyValue: string, toKeyValue: string, lang: 'ar' | 'en' = 'ar'): string {
  if (fromKeyValue === toKeyValue) return dayLabel(fromKeyValue, lang);
  const sameYear = fromKeyValue.slice(0, 4) === toKeyValue.slice(0, 4);
  const start = sameYear ? dayLabel(fromKeyValue, lang) : `${dayLabel(fromKeyValue, lang)} ${fromKeyValue.slice(0, 4)}`;
  return `${start} – ${dayLabel(toKeyValue, lang)} ${toKeyValue.slice(0, 4)}`;
}
