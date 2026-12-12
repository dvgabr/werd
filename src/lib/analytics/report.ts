import { fastingStats } from '../fasting';
import { addDaysKey } from '../habits';
import { adhkarGroupStats } from './adhkar';
import { buildAnalytics, categoryMetrics, habitRates, prayerBreakdown, type AnalyticsResult, type AnalyticsRows } from './engine';
import { compareMetrics, metricSet } from './metrics';
import { quranReadingStats, memorizationTotals, revisionTotals } from './quran';
import { resolvePeriod } from './period';
import type { CategoryMetrics, DaySummary, MetricSet, PeriodPreset, ResolvedPeriod } from './types';

export type ReportScope = 'daily' | 'weekly' | 'monthly' | 'yearly';

const SCOPE_PERIOD: Record<ReportScope, PeriodPreset> = {
  daily: 'today',
  weekly: 'thisWeek',
  monthly: 'thisMonth',
  yearly: 'thisYear',
};

export function scopePeriod(scope: ReportScope, todayKey: string): ResolvedPeriod {
  return resolvePeriod(SCOPE_PERIOD[scope], todayKey);
}

export type MonthPerformance = { monthKey: string; labelKey: string; required: MetricSet; optional: MetricSet };

/**
 * One report model for every scope. The screen picks the sections it shows; the
 * numbers all come from here so a daily and a yearly report can never disagree
 * about the same day.
 */
export type ReportModel = {
  scope: ReportScope;
  period: ResolvedPeriod;
  analytics: AnalyticsResult;
  categories: CategoryMetrics[];
  days: DaySummary[];
  bestDay: DaySummary | null;
  weakestDay: DaySummary | null;
  habits: ReturnType<typeof habitRates>;
  fasting: ReturnType<typeof fastingStats>;
  quran: ReturnType<typeof quranReadingStats>;
  /** Pages, Ayahs and minutes per day, for exports and day-level reports. */
  quranByDay: Map<string, { pages: number; ayat: number; minutes: number }>;
  memorization: ReturnType<typeof memorizationTotals>;
  revisions: ReturnType<typeof revisionTotals>;
  prayers: ReturnType<typeof prayerBreakdown>;
  months: MonthPerformance[];
  /** Required-prayer comparison with the previous equal period. */
  requiredComparison: ReturnType<typeof compareMetrics>;
};

function monthPerformance(rows: AnalyticsRows, period: ResolvedPeriod, todayKey: string): MonthPerformance[] {
  const out: MonthPerformance[] = [];
  const start = period.range.fromKey.slice(0, 7);
  const end = period.range.toKey.slice(0, 7);
  let [year, month] = start.split('-').map(Number);
  let guard = 0;
  while (guard < 24) {
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    if (monthKey > end) break;
    const fromKey = `${monthKey}-01`;
    const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const lastOfMonth = addDaysKey(nextMonth, -1);
    const toKey = lastOfMonth < todayKey ? lastOfMonth : todayKey;
    if (fromKey <= toKey) {
      out.push({
        monthKey,
        labelKey: monthKey,
        required: categoryMetrics(rows, 'prayer', { fromKey, toKey }, todayKey),
        optional: ['sunnah', 'adhkar', 'dhikr', 'fasting', 'quran', 'habits', 'routines'].reduce(
          (acc, key) => addAll(acc, categoryMetrics(rows, key as never, { fromKey, toKey }, todayKey)),
          metricSet({}),
        ),
      });
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    guard += 1;
  }
  return out;
}

function addAll(a: MetricSet, b: MetricSet): MetricSet {
  return metricSet({
    completed: a.completed + b.completed,
    partial: a.partial + b.partial,
    missed: a.missed + b.missed,
    unrecorded: a.unrecorded + b.unrecorded,
    scheduled: a.scheduled + b.scheduled,
  });
}

export function buildReport(args: { rows: AnalyticsRows; scope: ReportScope; todayKey: string }): ReportModel {
  const { rows, scope, todayKey } = args;
  const period = scopePeriod(scope, todayKey);
  const analytics = buildAnalytics({ rows, period, todayKey });
  const days = analytics.days;
  const scored = days.filter((d) => d.required.scheduled > 0);
  const bestDay = scored.length ? [...scored].sort((a, b) => b.required.percent - a.required.percent)[0] : null;
  const weakestDay = scored.length ? [...scored].sort((a, b) => a.required.percent - b.required.percent)[0] : null;
  const fastingRows = rows.fasting.filter((r) => r.date >= period.range.fromKey && r.date <= period.range.toKey);

  return {
    scope,
    period,
    analytics,
    categories: analytics.categories,
    days,
    bestDay,
    weakestDay,
    habits: habitRates(rows, period.range, todayKey),
    fasting: fastingStats(fastingRows, todayKey),
    quran: quranReadingStats(rows, period.range),
    quranByDay: (() => {
      const map = new Map<string, { pages: number; ayat: number; minutes: number }>();
      for (const record of rows.quran) {
        if (record.date < period.range.fromKey || record.date > period.range.toKey) continue;
        const acc = map.get(record.date) ?? { pages: 0, ayat: 0, minutes: 0 };
        acc.pages += Math.max(0, record.pages || 0);
        acc.ayat += Math.max(0, (record.ayahEnd || 0) - (record.ayahStart || 0) + 1);
        acc.minutes += Math.max(0, record.minutes || 0);
        map.set(record.date, acc);
      }
      return map;
    })(),
    memorization: memorizationTotals(rows),
    revisions: revisionTotals(rows, period.range, todayKey),
    prayers: prayerBreakdown(rows, period.range, todayKey),
    months: scope === 'yearly' ? monthPerformance(rows, period, todayKey) : [],
    requiredComparison: compareMetrics(analytics.required.current, analytics.required.previous),
  };
}
