import type { Comparison, MetricSet } from './types';

export const EMPTY_METRICS: MetricSet = {
  completed: 0,
  partial: 0,
  missed: 0,
  unrecorded: 0,
  scheduled: 0,
  percent: 0,
};

/** Build a metric set, deriving `scheduled` when it was not supplied. */
export function metricSet(counts: Partial<Omit<MetricSet, 'percent'>>): MetricSet {
  const completed = counts.completed ?? 0;
  const partial = counts.partial ?? 0;
  const missed = counts.missed ?? 0;
  const unrecorded = counts.unrecorded ?? 0;
  const scheduled = counts.scheduled ?? completed + partial + missed + unrecorded;
  return {
    completed,
    partial,
    missed,
    unrecorded,
    scheduled,
    percent: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
  };
}

export function addMetrics(a: MetricSet, b: MetricSet): MetricSet {
  return metricSet({
    completed: a.completed + b.completed,
    partial: a.partial + b.partial,
    missed: a.missed + b.missed,
    unrecorded: a.unrecorded + b.unrecorded,
    scheduled: a.scheduled + b.scheduled,
  });
}

/**
 * Compare two periods. A zero baseline never produces an infinite percentage:
 * the absolute delta is still reported and `percentDelta` is null.
 */
export function compareValues(current: number, previous: number, minEvidence = 1): Comparison {
  const delta = current - previous;
  if (previous === 0 && current === 0) {
    return { current, previous, delta: 0, percentDelta: null, direction: 'same', baseline: 'zero' };
  }
  if (previous === 0) {
    return { current, previous, delta, percentDelta: null, direction: 'up', baseline: 'zero' };
  }
  const percentDelta = Math.round((delta / previous) * 100);
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
  if (current < minEvidence && previous < minEvidence) {
    return { current, previous, delta, percentDelta, direction: 'insufficient', baseline: 'ok' };
  }
  return { current, previous, delta, percentDelta, direction, baseline: 'ok' };
}

/** Compare the completed counts of two metric sets. */
export function compareMetrics(current: MetricSet, previous: MetricSet | null): Comparison | null {
  if (!previous) return null;
  return compareValues(current.completed, previous.completed);
}

/** Whether a comparison can honestly be shown as a trend. */
export function isMeaningful(comparison: Comparison | null, minScheduled = 3): boolean {
  if (!comparison) return false;
  if (comparison.baseline === 'zero') return false;
  return comparison.current + comparison.previous >= minScheduled;
}

export function directionLabelKey(direction: Comparison['direction']): string {
  switch (direction) {
    case 'up':
      return 'analytics.trend.up';
    case 'down':
      return 'analytics.trend.down';
    case 'same':
      return 'analytics.trend.same';
    default:
      return 'analytics.trend.insufficient';
  }
}
