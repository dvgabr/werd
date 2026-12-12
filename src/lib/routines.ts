import type { Activity, DailyRecord, Routine, RoutineRecord, RoutineStep } from '../types';
import { completionPercent, weekdayOf } from './habits';

/**
 * Routines group existing activities into an ordered set (Stage 4 §3). A step
 * is not a copy of the activity: its completion is the activity's own record
 * for that day, so nothing is counted twice.
 */

export function routineActiveDays(routine: Pick<Routine, 'activeDays'>): number[] | null {
  if (!routine.activeDays) return null;
  const days = routine.activeDays
    .split(',')
    .map((d) => Number(d.trim()))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return days.length ? days : null;
}

export function routineRunsOn(routine: Pick<Routine, 'activeDays' | 'enabled'>, key: string): boolean {
  if (!routine.enabled) return false;
  const days = routineActiveDays(routine);
  if (!days) return true;
  return days.includes(weekdayOf(key));
}

export type RoutineProgress = {
  total: number;
  done: number;
  percent: number;
  status: RoutineRecord['status'];
  nextStep: RoutineStep | null;
};

/**
 * Progress of a routine on one day, read from the steps' own records.
 * A step counts when its activity reached its target that day.
 */
export function routineProgress(args: {
  steps: RoutineStep[];
  activities: Activity[];
  records: Record<string, DailyRecord | undefined>;
}): RoutineProgress {
  const { steps, activities, records } = args;
  const ordered = [...steps].sort((a, b) => a.sortOrder - b.sortOrder);
  let done = 0;
  let nextStep: RoutineStep | null = null;
  for (const step of ordered) {
    const activity = activities.find((a) => a.id === step.activityId);
    if (!activity) continue;
    const percent = completionPercent(activity, records[step.activityId]);
    if (percent >= 100) done += 1;
    else if (!nextStep) nextStep = step;
  }
  const total = ordered.filter((s) => activities.some((a) => a.id === s.activityId)).length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const status: RoutineRecord['status'] = total === 0 || done === 0 ? 'open' : done >= total ? 'completed' : 'partial';
  return { total, done, percent, status, nextStep };
}

/** How often a routine was finished over the days it actually runs. */
export function routineHistoryRate(args: {
  routine: Pick<Routine, 'activeDays' | 'enabled'>;
  records: RoutineRecord[];
  fromKey: string;
  toKey: string;
  weekdayOfKey: (key: string) => number;
}): { runs: number; completed: number; percent: number } {
  const { routine, records, fromKey, toKey, weekdayOfKey } = args;
  const days = routineActiveDays(routine);
  let runs = 0;
  let completed = 0;
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard < 1500) {
    const runsToday = days ? days.includes(weekdayOfKey(cursor)) : true;
    if (runsToday) {
      runs += 1;
      if (records.some((r) => r.date === cursor && r.status === 'completed')) completed += 1;
    }
    const d = new Date(`${cursor}T12:00:00`);
    d.setDate(d.getDate() + 1);
    cursor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    guard += 1;
  }
  return { runs, completed, percent: runs ? Math.round((completed / runs) * 100) : 0 };
}
