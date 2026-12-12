import { addDaysKey, parseDayKey } from '../habits';
import type { PeriodPreset, PeriodRange, ResolvedPeriod } from './types';

/**
 * Weeks start on Sunday. The app's week views and streak logic already count
 * Sunday-first, so analytics keeps one definition instead of inventing a second.
 */
export const WEEK_START_DAY = 0;

const PERIOD_LABEL: Record<PeriodPreset, string> = {
  today: 'analytics.period.today',
  yesterday: 'analytics.period.yesterday',
  thisWeek: 'analytics.period.thisWeek',
  lastWeek: 'analytics.period.lastWeek',
  thisMonth: 'analytics.period.thisMonth',
  lastMonth: 'analytics.period.lastMonth',
  last3Months: 'analytics.period.last3Months',
  last6Months: 'analytics.period.last6Months',
  thisYear: 'analytics.period.thisYear',
  custom: 'analytics.period.custom',
};

function dayOfMonthKey(key: string): { year: number; month: number } {
  const date = parseDayKey(key);
  return { year: date.getFullYear(), month: date.getMonth() };
}

function monthStartKey(year: number, month: number): string {
  const date = new Date(year, month, 1, 12, 0, 0, 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

function monthEndKey(year: number, month: number): string {
  const date = new Date(year, month + 1, 0, 12, 0, 0, 0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Whole days between two keys, inclusive. */
export function dayCount(range: PeriodRange): number {
  let count = 0;
  let cursor = range.fromKey;
  let guard = 0;
  while (cursor <= range.toKey && guard < 4000) {
    count += 1;
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return count;
}

/** The equal-length window that ends the day before `range` starts. */
export function previousRange(range: PeriodRange): PeriodRange | null {
  const days = dayCount(range);
  if (!days) return null;
  const toKey = addDaysKey(range.fromKey, -1);
  const fromKey = addDaysKey(toKey, -(days - 1));
  return { fromKey, toKey };
}

export function rangeOf(preset: Exclude<PeriodPreset, 'custom'>, todayKey: string): PeriodRange {
  const today = parseDayKey(todayKey);
  const { year, month } = dayOfMonthKey(todayKey);
  const weekOffset = (today.getDay() - WEEK_START_DAY + 7) % 7;
  switch (preset) {
    case 'today':
      return { fromKey: todayKey, toKey: todayKey };
    case 'yesterday': {
      const key = addDaysKey(todayKey, -1);
      return { fromKey: key, toKey: key };
    }
    case 'thisWeek': {
      return { fromKey: addDaysKey(todayKey, -weekOffset), toKey: todayKey };
    }
    case 'lastWeek': {
      const end = addDaysKey(todayKey, -weekOffset - 1);
      return { fromKey: addDaysKey(end, -6), toKey: end };
    }
    case 'thisMonth':
      return { fromKey: monthStartKey(year, month), toKey: todayKey };
    case 'lastMonth': {
      const start = monthStartKey(year, month - 1);
      const end = monthEndKey(year, month - 1);
      return { fromKey: start, toKey: end };
    }
    case 'last3Months':
      return { fromKey: monthStartKey(year, month - 2), toKey: todayKey };
    case 'last6Months':
      return { fromKey: monthStartKey(year, month - 5), toKey: todayKey };
    case 'thisYear':
      return { fromKey: `${year}-01-01`, toKey: todayKey };
    default:
      return { fromKey: todayKey, toKey: todayKey };
  }
}

/**
 * Resolve a preset (or an explicit custom range) into bounds plus the period it
 * should be compared against.
 */
export function resolvePeriod(
  preset: PeriodPreset,
  todayKey: string,
  custom?: PeriodRange,
): ResolvedPeriod {
  if (preset === 'custom') {
    const range = custom ?? { fromKey: todayKey, toKey: todayKey };
    const ordered: PeriodRange =
      range.fromKey <= range.toKey ? range : { fromKey: range.toKey, toKey: range.fromKey };
    return {
      preset,
      range: ordered,
      previous: previousRange(ordered),
      days: dayCount(ordered),
      labelKey: PERIOD_LABEL.custom,
    };
  }
  const range = rangeOf(preset, todayKey);
  return {
    preset,
    range,
    previous: previousRange(range),
    days: dayCount(range),
    labelKey: PERIOD_LABEL[preset],
  };
}

export function periodLabelKey(preset: PeriodPreset): string {
  return PERIOD_LABEL[preset];
}

/** True when a day key is inside the range, inclusive. */
export function inRange(key: string, range: PeriodRange): boolean {
  return key >= range.fromKey && key <= range.toKey;
}
