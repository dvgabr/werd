import { addDaysKey } from '../habits';
import { categoryMetrics, type AnalyticsRows } from './engine';
import { metricSet } from './metrics';
import type { DayState, MetricSet, PeriodRange } from './types';

export type HeatCategory = 'all' | 'prayer' | 'adhkar' | 'quran' | 'habits' | 'fasting';

const MEMBERS: Record<Exclude<HeatCategory, 'all'>, 'prayer' | 'adhkar' | 'quran' | 'habits' | 'fasting'> = {
  prayer: 'prayer',
  adhkar: 'adhkar',
  quran: 'quran',
  habits: 'habits',
  fasting: 'fasting',
};

const OPTIONAL: HeatCategory[] = ['adhkar', 'quran', 'habits', 'fasting'];

export type HeatCell = {
  key: string;
  state: DayState;
  metrics: MetricSet;
  /** True when the day has not happened yet. */
  future: boolean;
};

function stateOf(metrics: MetricSet, hasAnyRecord: boolean): DayState {
  if (metrics.scheduled === 0) return 'notScheduled';
  if (metrics.completed === metrics.scheduled) return 'completed';
  if (metrics.completed > 0 || metrics.partial > 0) return 'partial';
  if (metrics.missed > 0) return 'missed';
  if (hasAnyRecord) return 'missed';
  return 'unrecorded';
}

/**
 * One cell per day with the five states kept apart: a day nobody recorded is
 * "unrecorded", never a zero-performance day, and a day nothing was scheduled on
 * is "not scheduled".
 */
export function heatmapCells(args: {
  rows: AnalyticsRows;
  range: PeriodRange;
  category: HeatCategory;
  todayKey: string;
}): HeatCell[] {
  const { rows, range, category, todayKey } = args;
  const cells: HeatCell[] = [];
  let cursor = range.fromKey;
  let guard = 0;
  while (cursor <= range.toKey && guard < 800) {
    const dayRange = { fromKey: cursor, toKey: cursor };
    let metrics: MetricSet;
    if (category === 'all') {
      metrics = categoryMetrics(rows, 'prayer', dayRange, todayKey);
      for (const key of OPTIONAL) metrics = addSet(metrics, categoryMetrics(rows, key as never, dayRange, todayKey));
    } else {
      metrics = categoryMetrics(rows, MEMBERS[category] as never, dayRange, todayKey);
    }
    const hasRecord = metrics.completed + metrics.partial + metrics.missed > 0;
    cells.push({ key: cursor, state: stateOf(metrics, hasRecord), metrics, future: cursor > todayKey });
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return cells;
}

function addSet(a: MetricSet, b: MetricSet): MetricSet {
  return metricSet({
    completed: a.completed + b.completed,
    partial: a.partial + b.partial,
    missed: a.missed + b.missed,
    unrecorded: a.unrecorded + b.unrecorded,
    scheduled: a.scheduled + b.scheduled,
  });
}

/** The five states, in the order the legend shows them. */
export const HEAT_STATES: DayState[] = ['completed', 'partial', 'missed', 'unrecorded', 'notScheduled'];
