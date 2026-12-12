import {
  dhikrBetween,
  fastingBetween,
  listActivities,
  listAllScheduleHistory,
  listHadithReads,
  listMemorization,
  listRoutines,
  listTafsirReads,
  prayersBetween,
  quranBetween,
  recordsBetween,
  reviewsBetween,
  routineRecordsBetween,
} from '../../db/repositories';
import type { AnalyticsRows } from './engine';
import type { PeriodRange } from './types';
import { analyticsVersion, bumpAnalyticsVersion } from './version';

/**
 * One read of every table analytics needs, over a single range. Callers pass the
 * union of the period and the period it is compared with, so both are computed
 * from the same rows.
 */
export async function loadAnalyticsRows(range: PeriodRange): Promise<AnalyticsRows> {
  const [activities, scheduleHistory, records, prayers, quran, dhikr, fasting, routines, routineRecords, memorization, reviews, hadithReads, tafsirReads] =
    await Promise.all([
      listActivities(),
      listAllScheduleHistory(),
      recordsBetween(range.fromKey, range.toKey),
      prayersBetween(range.fromKey, range.toKey),
      quranBetween(range.fromKey, range.toKey),
      dhikrBetween(range.fromKey, range.toKey),
      fastingBetween(range.fromKey, range.toKey),
      listRoutines(),
      routineRecordsBetween(range.fromKey, range.toKey),
      listMemorization(),
      reviewsBetween(`${range.fromKey}T00:00:00`, `${range.toKey}T23:59:59`),
      listHadithReads(range.fromKey, `${range.toKey}T23:59:59`),
      listTafsirReads(range.fromKey, `${range.toKey}T23:59:59`),
    ]);
  return {
    activities,
    scheduleHistory,
    records,
    prayers,
    quran,
    dhikr,
    fasting,
    routines,
    routineRecords,
    memorization,
    reviews,
    hadithReads,
    tafsirReads,
  };
}

type CacheEntry = { at: number; rows: AnalyticsRows };

const cache = new Map<string, CacheEntry>();
/** Analytics are expensive; a short cache keeps screen switches instant. */
const TTL_MS = 15_000;

/** Drop cached rows after any write that analytics reads. */
export function invalidateAnalytics(): void {
  cache.clear();
  bumpAnalyticsVersion();
}

export async function loadAnalyticsRowsCached(range: PeriodRange): Promise<AnalyticsRows> {
  const key = `${range.fromKey}:${range.toKey}:${analyticsVersion()}`;
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < TTL_MS) return hit.rows;
  const rows = await loadAnalyticsRows(range);
  cache.set(key, { at: now, rows });
  return rows;
}

/** Union of a range and its comparison range, for a single read. */
export function unionRange(range: PeriodRange, previous: PeriodRange | null): PeriodRange {
  if (!previous) return range;
  return {
    fromKey: previous.fromKey < range.fromKey ? previous.fromKey : range.fromKey,
    toKey: previous.toKey > range.toKey ? previous.toKey : range.toKey,
  };
}
