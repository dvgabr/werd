import type { Activity, DailyRecord, HabitSchedule, ScheduleHistoryEntry, TargetPeriod, TrackingType } from '../types';

/**
 * The habit engine (Stage 4 §1–2, §7.4). It is pure on purpose: the screens and
 * the store pass records in and get answers back, so every rule below can be
 * tested without a database or a device.
 */

const DAY_MS = 86400000;

export function dayKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDayKey(key: string): Date {
  return new Date(`${key}T12:00:00`);
}

export function addDaysKey(key: string, days: number): string {
  return dayKeyOf(new Date(parseDayKey(key).getTime() + days * DAY_MS));
}

export function weekdayOf(key: string): number {
  return parseDayKey(key).getDay();
}

/** The schedule stored on the activity, falling back to its legacy frequency/days pair. */
export function parseSchedule(activity: Pick<Activity, 'scheduleConfig' | 'frequency' | 'days' | 'target'>): HabitSchedule {
  if (activity.scheduleConfig) {
    try {
      const parsed = JSON.parse(activity.scheduleConfig) as HabitSchedule;
      if (parsed && typeof parsed.kind === 'string') return parsed;
    } catch {
      // A malformed config falls back to the legacy columns rather than hiding the habit.
    }
  }
  if (activity.frequency === 'days' && activity.days) {
    const weekdays = activity.days
      .split(',')
      .map((d) => Number(d.trim()))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    if (weekdays.length) return { kind: 'weekdays', weekdays };
  }
  if (activity.frequency === 'weekly') return { kind: 'weeklyTarget', perWeek: Math.max(1, activity.target) };
  return { kind: 'daily' };
}

/**
 * The schedule that was in force on a given day. Without history the current
 * schedule is used, which is the honest answer for days before history existed.
 */
export function scheduleAt(history: ScheduleHistoryEntry[], activity: Activity, key: string): HabitSchedule {
  const entries = history
    .filter((h) => h.activityId === activity.id && h.effectiveFrom <= key && (!h.effectiveUntil || h.effectiveUntil >= key))
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (!entries.length) return parseSchedule(activity);
  const entry = entries[0];
  if (!entry.scheduleConfig) return parseSchedule({ ...activity, scheduleConfig: null });
  try {
    return JSON.parse(entry.scheduleConfig) as HabitSchedule;
  } catch {
    return parseSchedule(activity);
  }
}

/** Target in force on a day, honouring schedule history. */
export function targetAt(history: ScheduleHistoryEntry[], activity: Activity, key: string): number {
  const entries = history
    .filter((h) => h.activityId === activity.id && h.effectiveFrom <= key && (!h.effectiveUntil || h.effectiveUntil >= key))
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (entries.length) return entries[0].targetValue;
  return activity.target;
}

/**
 * Archived habits are not expected any more, but their past must stay readable.
 * A day counts for history when it is on or before the last day that has a
 * record, which is the only archive date the data actually proves.
 */
function activityForHistory(activity: Activity, key: string, records?: Record<string, DailyRecord | undefined>): Activity {
  if (!activity.archived || !records) return activity;
  const days = Object.keys(records).filter((d) => records[d]).sort();
  const last = days.length ? days[days.length - 1] : null;
  if (last && key <= last) return { ...activity, archived: false };
  return activity;
}

/** True when the habit is expected on this day at all (before any record is read). */
export function isScheduledOn(
  activity: Activity,
  key: string,
  schedule: HabitSchedule = parseSchedule(activity),
): boolean {
  if (activity.archived) return false;
  // A habit cannot have missed days before it existed: without an explicit
  // start date, the day it was created is the start.
  const start = activity.startDate ?? activity.createdAt.slice(0, 10);
  if (key < start) return false;
  if (activity.endDate && key > activity.endDate) return false;
  // A paused habit is not expected, so its empty days must not look like misses.
  if (activity.paused) return false;

  switch (schedule.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return (schedule.weekdays ?? []).includes(weekdayOf(key));
    case 'monthDays':
      return (schedule.monthDays ?? []).includes(parseDayKey(key).getDate());
    case 'once':
      return schedule.date === key;
    case 'weeklyTarget':
    case 'monthlyTarget':
      // A count-per-period habit can be done on any day of the period.
      return true;
    default:
      return true;
  }
}

/** Every scheduled day between two keys, inclusive. */
export function scheduledDays(activity: Activity, fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard < 1500) {
    if (isScheduledOn(activity, cursor)) out.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return out;
}

/** How much of a habit's target a record represents, as a whole percentage. */
export function completionPercent(activity: Activity, record: DailyRecord | null | undefined, target = activity.target): number {
  if (!record) return 0;
  if (record.completed) return 100;
  if (activity.tracking === 'boolean') return record.value > 0 ? 100 : 0;
  if (activity.tracking === 'checklist') {
    const steps = checklistSteps(activity);
    if (!steps.length) return record.completed ? 100 : 0;
    return Math.max(0, Math.min(100, Math.round((record.value / steps.length) * 100)));
  }
  if (!target || target <= 0) return record.value > 0 ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((record.value / target) * 100)));
}

export function checklistSteps(activity: Pick<Activity, 'checklist'>): string[] {
  if (!activity.checklist) return [];
  try {
    const parsed = JSON.parse(activity.checklist) as unknown;
    return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

export type StreakResult = {
  current: number;
  longest: number;
  /** Scheduled days with no record at all. */
  missing: number;
  /** Scheduled days with a record that did not reach the target. */
  incomplete: number;
};

/**
 * Streaks over scheduled days only (Stage 4 §7.4):
 * - unscheduled days are skipped, never counted and never break the run;
 * - future days are ignored;
 * - a paused or archived habit produces no occurrences, so it cannot break a run;
 * - today is a grace day: an empty today is not a miss yet;
 * - missing records and explicit incomplete records are reported separately.
 */
/**
 * Streak in whole periods for habits that carry a weekly or monthly target: a
 * week counts when the habit was completed `perWeek` times inside it. The period
 * in progress is a grace period, exactly like today is for daily habits.
 */
export function periodStreak(args: {
  activity: Activity;
  records: Record<string, DailyRecord | undefined>;
  todayKey: string;
  fromKey: string;
  perPeriod: number;
  period: 'week' | 'month';
  history?: ScheduleHistoryEntry[];
}): { current: number; longest: number } {
  const { activity, records, todayKey, fromKey, perPeriod, period, history = [] } = args;
  const buckets = new Map<string, { done: number; key: string }>();
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= todayKey && guard < 1500) {
    const date = parseDayKey(cursor);
    const bucketKey =
      period === 'week'
        ? addDaysKey(cursor, -date.getDay())
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(bucketKey) ?? { done: 0, key: bucketKey };
    const target = targetAt(history, activity, cursor);
    if (completionPercent(activity, records[cursor], target) >= 100) bucket.done += 1;
    buckets.set(bucketKey, bucket);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  const ordered = [...buckets.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
  let longest = 0;
  let run = 0;
  let current = 0;
  const currentKey = period === 'week'
    ? addDaysKey(todayKey, -parseDayKey(todayKey).getDay())
    : todayKey.slice(0, 7);
  for (const bucket of ordered) {
    if (bucket.done >= perPeriod) {
      run += 1;
      longest = Math.max(longest, run);
      current = run;
    } else if (bucket.key === currentKey) {
      // The period in progress is still open: it neither counts nor breaks.
      continue;
    } else {
      run = 0;
      current = 0;
    }
  }
  return { current, longest };
}

export function habitStreak(args: {
  activity: Activity;
  records: Record<string, DailyRecord | undefined>;
  todayKey: string;
  fromKey: string;
  threshold?: number;
  history?: ScheduleHistoryEntry[];
  /** Count today as a closed day, for reports over a range that already ended. */
  includeToday?: boolean;
}): StreakResult {
  const { activity, records, todayKey, fromKey, threshold = 100, history = [], includeToday = false } = args;
  const schedule = scheduleAt(history, activity, todayKey);
  if (schedule.kind === 'weeklyTarget' || schedule.kind === 'monthlyTarget') {
    const perPeriod = schedule.kind === 'weeklyTarget' ? schedule.perWeek ?? activity.target : schedule.perMonth ?? activity.target;
    const period = periodStreak({
      activity,
      records,
      todayKey,
      fromKey,
      perPeriod: Math.max(1, perPeriod),
      period: schedule.kind === 'weeklyTarget' ? 'week' : 'month',
      history,
    });
    return { current: period.current, longest: period.longest, missing: 0, incomplete: 0 };
  }
  let current = 0;
  let longest = 0;
  let run = 0;
  let missing = 0;
  let incomplete = 0;

  let cursor = fromKey;
  let guard = 0;
  while (cursor <= todayKey && guard < 1500) {
    const view = activityForHistory(activity, cursor, records);
    const schedule = scheduleAt(history, activity, cursor);
    const scheduled = isScheduledOn(view, cursor, schedule);
    if (scheduled) {
      const record = records[cursor];
      const target = targetAt(history, activity, cursor);
      const percent = completionPercent(activity, record, target);
      const done = percent >= threshold;
      if (done) {
        run += 1;
        longest = Math.max(longest, run);
      } else if (!record && cursor === todayKey && !includeToday) {
        // Today is still in progress: it neither counts nor breaks the run.
      } else {
        if (!record) missing += 1;
        else incomplete += 1;
        run = 0;
      }
    }
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  // The current streak is the run that reaches the latest scheduled day, not the
  // first run in the window: an old gap must not hide a live streak.
  current = run;
  return { current, longest, missing, incomplete };
}

/** Completion rate of a habit over its scheduled days, ignoring days it was not scheduled. */
export function habitCompletionRate(args: {
  activity: Activity;
  records: Record<string, DailyRecord | undefined>;
  fromKey: string;
  toKey: string;
  history?: ScheduleHistoryEntry[];
}): { scheduled: number; completed: number; percent: number; averagePercent: number } {
  const { activity, records, fromKey, toKey, history = [] } = args;
  let scheduled = 0;
  let completed = 0;
  let sum = 0;
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard < 1500) {
    const view = activityForHistory(activity, cursor, records);
    const schedule = scheduleAt(history, activity, cursor);
    if (isScheduledOn(view, cursor, schedule)) {
      scheduled += 1;
      const percent = completionPercent(activity, records[cursor], targetAt(history, activity, cursor));
      sum += percent;
      if (percent >= 100) completed += 1;
    }
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return {
    scheduled,
    completed,
    percent: scheduled ? Math.round((completed / scheduled) * 100) : 0,
    averagePercent: scheduled ? Math.round(sum / scheduled) : 0,
  };
}

/** Weekly-target habits count occurrences in the week rather than requiring a specific day. */
export function periodProgress(args: {
  activity: Activity;
  records: Record<string, DailyRecord | undefined>;
  keys: string[];
  target: number;
}): { done: number; target: number; percent: number } {
  const { activity, records, keys, target } = args;
  let done = 0;
  for (const key of keys) {
    if (completionPercent(activity, records[key]) >= 100) done += 1;
  }
  return { done, target, percent: target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0 };
}

export const TRACKING_LABEL_KEY: Record<TrackingType, string> = {
  boolean: 'habit.trackBoolean',
  counter: 'habit.trackCounter',
  duration: 'habit.trackDuration',
  quantity: 'habit.trackQuantity',
  checklist: 'habit.trackChecklist',
  percent: 'habit.trackPercent',
};

export const VERIFICATION_LABEL_KEY: Record<string, string> = {
  sunnah_muakkadah: 'verify.muakkadah',
  sunnah: 'verify.sunnah',
  mustahabb: 'verify.mustahabb',
  personal: 'verify.personal',
};

export const PERIOD_LABEL_KEY: Record<TargetPeriod, string> = {
  day: 'period.day',
  week: 'period.week',
  month: 'period.month',
};

/* ------------------------- Stage 5: week comparison ------------------------- */

export type WeekComparison = {
  thisWeek: { scheduled: number; completed: number; percent: number };
  lastWeek: { scheduled: number; completed: number; percent: number };
  /** Percentage-point change between the two weeks. */
  delta: number;
};

/**
 * Compares the last seven days with the seven before them, counting scheduled
 * days only. Both windows use the schedule that was in force on each day, so a
 * mid-week schedule change does not rewrite the previous week.
 */
export function compareWeeks(args: {
  activity: Activity;
  records: Record<string, DailyRecord | undefined>;
  todayKey: string;
  history?: ScheduleHistoryEntry[];
}): WeekComparison {
  const { activity, records, todayKey, history = [] } = args;
  const window = (endOffset: number) => {
    const toKey = addDaysKey(todayKey, endOffset);
    const fromKey = addDaysKey(toKey, -6);
    return habitCompletionRate({ activity, records, fromKey, toKey, history });
  };
  const thisWeek = window(0);
  const lastWeek = window(-7);
  return {
    thisWeek: { scheduled: thisWeek.scheduled, completed: thisWeek.completed, percent: thisWeek.percent },
    lastWeek: { scheduled: lastWeek.scheduled, completed: lastWeek.completed, percent: lastWeek.percent },
    delta: thisWeek.percent - lastWeek.percent,
  };
}
