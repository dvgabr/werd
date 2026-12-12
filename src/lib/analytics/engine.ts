import {
  addDaysKey,
  completionPercent,
  habitCompletionRate,
  isScheduledOn,
  scheduleAt,
  targetAt,
} from '../habits';
import { fastingStatusOf } from '../fasting';
import { routineRunsOn } from '../routines';
import { addMetrics, compareMetrics, metricSet } from './metrics';
import { inRange } from './period';
import type {
  AnalyticsCategory,
  CategoryMetrics,
  DaySummary,
  MetricSet,
  PeriodRange,
  ResolvedPeriod,
} from './types';
import type {
  Activity,
  DailyRecord,
  DhikrSession,
  FastingRecord,
  HadithRead,
  Memorization,
  MemorizationReview,
  PrayerRecord,
  QuranRecord,
  Routine,
  RoutineRecord,
  ScheduleHistoryEntry,
  TafsirRead,
} from '../../types';

/** Everything the analytics engine reads. Loaded once per period by the caller. */
export type AnalyticsRows = {
  activities: Activity[];
  records: DailyRecord[];
  scheduleHistory: ScheduleHistoryEntry[];
  prayers: PrayerRecord[];
  quran: QuranRecord[];
  dhikr: DhikrSession[];
  fasting: FastingRecord[];
  routines: Routine[];
  routineRecords: RoutineRecord[];
  memorization: Memorization[];
  reviews: MemorizationReview[];
  hadithReads: HadithRead[];
  tafsirReads: TafsirRead[];
};

export const EMPTY_ROWS: AnalyticsRows = {
  activities: [],
  records: [],
  scheduleHistory: [],
  prayers: [],
  quran: [],
  dhikr: [],
  fasting: [],
  routines: [],
  routineRecords: [],
  memorization: [],
  reviews: [],
  hadithReads: [],
  tafsirReads: [],
};

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** Activity categories that are tracked through daily_records. */
const ACTIVITY_CATEGORY: Partial<Record<Activity['category'], AnalyticsCategory>> = {
  sunnah: 'sunnah',
  adhkar: 'adhkar',
  quran: 'quran',
  dhikr: 'dhikr',
  habit: 'habits',
  fasting: 'fasting',
};

export const CATEGORY_ORDER: AnalyticsCategory[] = [
  'prayer',
  'sunnah',
  'adhkar',
  'quran',
  'memorization',
  'revision',
  'hadith',
  'tafsir',
  'dhikr',
  'habits',
  'routines',
  'fasting',
];

function dayList(range: PeriodRange, todayKey: string): string[] {
  const days: string[] = [];
  let cursor = range.fromKey;
  let guard = 0;
  const last = range.toKey < todayKey ? range.toKey : todayKey;
  while (cursor <= last && guard < 4000) {
    days.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return days;
}

/**
 * Prayer analytics. An unrecorded prayer stays unrecorded: only a written
 * status of missed counts as a miss.
 */
export function prayerMetrics(rows: AnalyticsRows, range: PeriodRange, todayKey: string): MetricSet {
  const days = dayList(range, todayKey);
  const byKey = new Map<string, PrayerRecord>();
  for (const p of rows.prayers) byKey.set(`${p.prayer}:${p.date}`, p);
  let completed = 0;
  let missed = 0;
  let unrecorded = 0;
  for (const day of days) {
    for (const prayer of PRAYERS) {
      const record = byKey.get(`${prayer}:${day}`);
      const status = record?.status ?? 'none';
      if (status === 'ontime' || status === 'late') completed += 1;
      else if (status === 'missed') missed += 1;
      else unrecorded += 1;
    }
  }
  return metricSet({ completed, missed, unrecorded, scheduled: completed + missed + unrecorded });
}

/** Day-by-day counts of on-time, late, missed and unrecorded prayers. */
export function prayerBreakdown(rows: AnalyticsRows, range: PeriodRange, todayKey: string) {
  const days = dayList(range, todayKey);
  const byKey = new Map<string, PrayerRecord>();
  for (const p of rows.prayers) byKey.set(`${p.prayer}:${p.date}`, p);
  return PRAYERS.map((prayer) => {
    let onTime = 0;
    let late = 0;
    let missed = 0;
    let unrecorded = 0;
    const trend: { date: string; percent: number }[] = [];
    for (const day of days) {
      const status = byKey.get(`${prayer}:${day}`)?.status ?? 'none';
      if (status === 'ontime') onTime += 1;
      else if (status === 'late') late += 1;
      else if (status === 'missed') missed += 1;
      else unrecorded += 1;
      trend.push({ date: day, percent: status === 'ontime' || status === 'late' ? 100 : 0 });
    }
    const scheduled = onTime + late + missed + unrecorded;
    return {
      prayer,
      scheduled,
      completed: onTime + late,
      onTime,
      late,
      missed,
      unrecorded,
      percent: scheduled ? Math.round(((onTime + late) / scheduled) * 100) : 0,
      trend,
    };
  });
}

/** Metrics for one activity-backed category, honouring the schedule of each day. */
export function activityMetrics(
  rows: AnalyticsRows,
  category: AnalyticsCategory,
  range: PeriodRange,
  todayKey: string,
): MetricSet {
  const days = dayList(range, todayKey);
  const records = new Map<string, DailyRecord>();
  for (const record of rows.records) records.set(`${record.activityId}:${record.date}`, record);
  let completed = 0;
  let partial = 0;
  let missed = 0;
  let unrecorded = 0;
  for (const activity of rows.activities) {
    if (ACTIVITY_CATEGORY[activity.category] !== category) continue;
    for (const day of days) {
      const schedule = scheduleAt(rows.scheduleHistory, activity, day);
      if (!isScheduledOn(activity, day, schedule)) continue;
      const record = records.get(`${activity.id}:${day}`);
      if (!record) {
        unrecorded += 1;
        continue;
      }
      const target = targetAt(rows.scheduleHistory, activity, day);
      const percent = completionPercent(activity, record, target);
      if (percent >= 100) completed += 1;
      else if (percent > 0) partial += 1;
      else missed += 1;
    }
  }
  return metricSet({ completed, partial, missed, unrecorded });
}

/** Revision sessions: a review that fell due and was never completed is overdue. */
export function revisionMetrics(rows: AnalyticsRows, range: PeriodRange, todayKey: string): MetricSet {
  let completed = 0;
  let missed = 0;
  let unrecorded = 0;
  for (const review of rows.reviews) {
    const due = review.scheduledAt.slice(0, 10);
    if (!inRange(due, range) || due > todayKey) continue;
    if (review.completedAt) completed += 1;
    else if (due < todayKey) missed += 1;
    else unrecorded += 1;
  }
  return metricSet({ completed, missed, unrecorded });
}

export function fastingMetrics(rows: AnalyticsRows, range: PeriodRange, todayKey: string): MetricSet {
  let completed = 0;
  let missed = 0;
  let unrecorded = 0;
  for (const record of rows.fasting) {
    if (!inRange(record.date, range) || record.date > todayKey) continue;
    const status = fastingStatusOf(record);
    if (status === 'completed') completed += 1;
    else if (status === 'cancelled') continue; // a cancelled plan was never a commitment
    else if (status === 'planned') {
      if (record.date < todayKey) missed += 1;
      else unrecorded += 1;
    }
  }
  return metricSet({ completed, missed, unrecorded });
}

export function routineMetrics(rows: AnalyticsRows, range: PeriodRange, todayKey: string): MetricSet {
  const days = dayList(range, todayKey);
  const byKey = new Map<string, RoutineRecord>();
  for (const record of rows.routineRecords) byKey.set(`${record.routineId}:${record.date}`, record);
  let completed = 0;
  let partial = 0;
  let missed = 0;
  let unrecorded = 0;
  for (const routine of rows.routines) {
    for (const day of days) {
      if (!routineRunsOn(routine, day)) continue;
      const record = byKey.get(`${routine.id}:${day}`);
      if (!record) unrecorded += 1;
      else if (record.status === 'completed') completed += 1;
      else if (record.status === 'partial') partial += 1;
      else missed += 1;
    }
  }
  return metricSet({ completed, partial, missed, unrecorded });
}

/** Days on which at least one Hadith or Tafsir passage was read. */
function readDays(reads: { at: string }[], range: PeriodRange, todayKey: string): number {
  const days = new Set<string>();
  for (const read of reads) {
    const day = read.at.slice(0, 10);
    if (inRange(day, range) && day <= todayKey) days.add(day);
  }
  return days.size;
}

export function categoryMetrics(
  rows: AnalyticsRows,
  category: AnalyticsCategory,
  range: PeriodRange,
  todayKey: string,
): MetricSet {
  switch (category) {
    case 'prayer':
      return prayerMetrics(rows, range, todayKey);
    case 'revision':
      return revisionMetrics(rows, range, todayKey);
    case 'fasting':
      return fastingMetrics(rows, range, todayKey);
    case 'routines':
      return routineMetrics(rows, range, todayKey);
    case 'hadith': {
      const days = readDays(rows.hadithReads.map((r) => ({ at: r.readAt })), range, todayKey);
      return metricSet({ completed: days, scheduled: dayList(range, todayKey).length });
    }
    case 'tafsir': {
      const days = readDays(rows.tafsirReads.map((r) => ({ at: r.readAt })), range, todayKey);
      return metricSet({ completed: days, scheduled: dayList(range, todayKey).length });
    }
    case 'memorization': {
      const days = new Set<string>();
      for (const memo of rows.memorization) {
        const day = memo.createdAt.slice(0, 10);
        if (inRange(day, range) && day <= todayKey) days.add(day);
      }
      const ranges = rows.memorization.filter((m) => {
        const day = m.createdAt.slice(0, 10);
        return inRange(day, range) && day <= todayKey;
      }).length;
      return metricSet({ completed: ranges, scheduled: ranges, unrecorded: 0 });
    }
    default:
      return activityMetrics(rows, category, range, todayKey);
  }
}

const COUNT_ONLY: AnalyticsCategory[] = ['hadith', 'tafsir', 'memorization'];

export type MetricGroupKey = 'required' | 'voluntary' | 'quran' | 'habits';

/**
 * The four metrics the spec keeps apart: obligatory prayer, voluntary worship,
 * Quran and revision, and personal habits. They are never averaged together.
 */
export const METRIC_GROUPS: { key: MetricGroupKey; categories: AnalyticsCategory[] }[] = [
  { key: 'required', categories: ['prayer'] },
  { key: 'voluntary', categories: ['sunnah', 'adhkar', 'dhikr', 'fasting'] },
  { key: 'quran', categories: ['quran', 'revision'] },
  { key: 'habits', categories: ['habits', 'routines'] },
];

export type MetricGroup = {
  key: MetricGroupKey;
  current: MetricSet;
  previous: MetricSet | null;
  comparison: ReturnType<typeof compareMetrics>;
};

export type AnalyticsResult = {
  period: ResolvedPeriod;
  groups: MetricGroup[];
  todayKey: string;
  categories: CategoryMetrics[];
  /** Obligatory prayers only. */
  required: { current: MetricSet; previous: MetricSet | null };
  /** Voluntary worship and personal habits, reported beside the obligatory. */
  optional: { current: MetricSet; previous: MetricSet | null };
  days: DaySummary[];
};

function daySummary(
  rows: AnalyticsRows,
  day: string,
  todayKey: string,
): DaySummary {
  const range = { fromKey: day, toKey: day };
  const required = prayerMetrics(rows, range, todayKey);
  let optional = metricSet({});
  for (const category of CATEGORY_ORDER) {
    if (category === 'prayer') continue;
    optional = addMetrics(optional, categoryMetrics(rows, category, range, todayKey));
  }
  const state = required.scheduled === 0
    ? 'notScheduled'
    : required.completed === required.scheduled
      ? 'completed'
      : required.completed > 0
        ? 'partial'
        : required.missed > 0 && required.unrecorded === 0
          ? 'missed'
          : 'unrecorded';
  return { key: day, required, optional, state };
}

/**
 * The one place analytics numbers come from. Screens render this; they never
 * recompute a percentage of their own.
 */
export function buildAnalytics(args: {
  rows: AnalyticsRows;
  period: ResolvedPeriod;
  todayKey: string;
}): AnalyticsResult {
  const { rows, period, todayKey } = args;
  const previousRows: AnalyticsRows | null = period.previous ? rows : null;
  const categories: CategoryMetrics[] = CATEGORY_ORDER.map((key) => {
    const current = categoryMetrics(rows, key, period.range, todayKey);
    const previous = period.previous ? categoryMetrics(rows, key, period.previous, todayKey) : null;
    return {
      key,
      measure: COUNT_ONLY.includes(key) ? 'count' : 'completion',
      metrics: current,
      previous,
      comparison: compareMetrics(current, previous),
    };
  });

  const groups: MetricGroup[] = METRIC_GROUPS.map((group) => {
    let current = metricSet({});
    let previous = period.previous ? metricSet({}) : null;
    for (const category of group.categories) {
      current = addMetrics(current, categoryMetrics(rows, category, period.range, todayKey));
      if (previous) previous = addMetrics(previous, categoryMetrics(rows, category, period.previous!, todayKey));
    }
    return { key: group.key, current, previous, comparison: compareMetrics(current, previous) };
  });

  const requiredCurrent = categoryMetrics(rows, 'prayer', period.range, todayKey);
  const requiredPrevious = period.previous ? categoryMetrics(rows, 'prayer', period.previous, todayKey) : null;
  let optionalCurrent = metricSet({});
  let optionalPrevious = period.previous ? metricSet({}) : null;
  for (const category of CATEGORY_ORDER) {
    if (category === 'prayer' || COUNT_ONLY.includes(category)) continue;
    optionalCurrent = addMetrics(optionalCurrent, categoryMetrics(rows, category, period.range, todayKey));
    if (optionalPrevious) {
      optionalPrevious = addMetrics(optionalPrevious, categoryMetrics(rows, category, period.previous!, todayKey));
    }
  }

  const days = dayList(period.range, todayKey).map((day) => daySummary(rows, day, todayKey));
  void previousRows;

  return {
    period,
    todayKey,
    groups,
    categories,
    required: { current: requiredCurrent, previous: requiredPrevious },
    optional: { current: optionalCurrent, previous: optionalPrevious },
    days,
  };
}

export function categoryOf(result: AnalyticsResult, key: AnalyticsCategory): CategoryMetrics {
  return (
    result.categories.find((c) => c.key === key) ?? {
      key,
      measure: 'completion',
      metrics: metricSet({}),
      previous: null,
      comparison: null,
    }
  );
}

/** Total completed occurrences in a period, for "most consistent" style lists. */
export function habitRates(rows: AnalyticsRows, range: PeriodRange, todayKey: string) {
  return rows.activities
    .filter((a) => a.category === 'habit')
    .map((activity) => {
      const records: Record<string, DailyRecord | undefined> = {};
      for (const record of rows.records) {
        if (record.activityId === activity.id) records[record.date] = record;
      }
      const history = rows.scheduleHistory.filter((h) => h.activityId === activity.id);
      const rate = habitCompletionRate({ activity, records, fromKey: range.fromKey, toKey: range.toKey, history });
      return { activity, ...rate };
    });
}
