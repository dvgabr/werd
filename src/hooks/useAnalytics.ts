import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { dayKey } from '../lib/format';
import { fastingStats } from '../lib/fasting';
import {
  adhkarGroupStats,
  buildAnalytics,
  buildInsights,
  buildReport,
  habitRates,
  heatmapCells,
  memorizationTotals,
  prayerBreakdown,
  quranReadingStats,
  resolvePeriod,
  revisionTotals,
  scopePeriod,
} from '../lib/analytics';
import type {
  AnalyticsResult,
  HeatCategory,
  Insight,
  PeriodPreset,
  PeriodRange,
  ReportModel,
  ReportScope,
  ResolvedPeriod,
} from '../lib/analytics';
import { addDaysKey, habitStreak } from '../lib/habits';
import type { DailyRecord } from '../types';
import { loadAnalyticsRowsCached, unionRange } from '../lib/analytics/load';

export type AnalyticsState = {
  result: AnalyticsResult | null;
  period: ResolvedPeriod;
  loading: boolean;
  error: string | null;
};

/**
 * Reads the analytics engine for one period. Screens use this and render what it
 * returns; no screen recomputes a percentage on its own.
 */
export function useAnalytics(preset: PeriodPreset, custom?: PeriodRange): AnalyticsState {
  const activities = useStore((s) => s.activities);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const settingsVersion = useStore((s) => s.settings);
  const todayKey = dayKey(new Date());
  const customFrom = custom?.fromKey;
  const customTo = custom?.toKey;
  const period = useMemo(
    () => resolvePeriod(preset, todayKey, customFrom && customTo ? { fromKey: customFrom, toKey: customTo } : undefined),
    [preset, todayKey, customFrom, customTo],
  );
  const [state, setState] = useState<{ result: AnalyticsResult | null; loading: boolean; error: string | null }>({
    result: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await loadAnalyticsRowsCached(unionRange(period.range, period.previous));
        const result = buildAnalytics({ rows, period, todayKey });
        if (alive) setState({ result, loading: false, error: null });
      } catch (e) {
        if (alive) setState({ result: null, loading: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, activities, recordsVersion, prayersVersion, settingsVersion]);

  return { ...state, period };
}


export type PrayerAnalyticsState = {
  rows: ReturnType<typeof prayerBreakdown>;
  previous: { completed: number; scheduled: number } | null;
  period: ResolvedPeriod;
  loading: boolean;
};

/** Per-prayer detail for the prayer analytics screen. */
export function usePrayerAnalytics(preset: PeriodPreset): PrayerAnalyticsState {
  const activities = useStore((s) => s.activities);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);
  const [state, setState] = useState<{ rows: ReturnType<typeof prayerBreakdown>; previous: { completed: number; scheduled: number } | null; loading: boolean }>({
    rows: [],
    previous: null,
    loading: true,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(unionRange(period.range, period.previous));
      const breakdown = prayerBreakdown(rows, period.range, todayKey);
      const prev = period.previous ? prayerBreakdown(rows, period.previous, todayKey) : null;
      const previous = prev
        ? {
            completed: prev.reduce((sum, p) => sum + p.completed, 0),
            scheduled: prev.reduce((sum, p) => sum + p.scheduled, 0),
          }
        : null;
      if (alive) setState({ rows: breakdown, previous, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, activities, recordsVersion, prayersVersion]);

  return { ...state, period };
}


export type HabitAnalyticsState = {
  rows: { activity: { id: string; titleAr: string; titleEn: string }; completed: number; scheduled: number; percent: number; missing: number; incomplete: number; streak: { current: number; longest: number } }[];
  period: ResolvedPeriod;
  loading: boolean;
};

/** Per-habit detail: rate for the period, plus the streak from its own schedule. */
export function useHabitAnalytics(preset: PeriodPreset): HabitAnalyticsState {
  const activities = useStore((s) => s.activities);
  const scheduleHistory = useStore((s) => s.scheduleHistory);
  const recordsVersion = useStore((s) => s.records);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);
  const [state, setState] = useState<{ rows: HabitAnalyticsState['rows']; loading: boolean }>({ rows: [], loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const streakFrom = addDaysKey(todayKey, -89);
      const rows = await loadAnalyticsRowsCached({ fromKey: streakFrom < period.range.fromKey ? streakFrom : period.range.fromKey, toKey: period.range.toKey });
      const rates = habitRates(rows, period.range, todayKey);
      const mapped = rates.map((entry) => {
        const records: Record<string, DailyRecord | undefined> = {};
        for (const record of rows.records) if (record.activityId === entry.activity.id) records[record.date] = record;
        const streak = habitStreak({
          activity: entry.activity,
          records,
          todayKey,
          fromKey: streakFrom,
          history: rows.scheduleHistory.filter((h) => h.activityId === entry.activity.id),
        });
        return {
          activity: entry.activity,
          completed: entry.completed,
          scheduled: entry.scheduled,
          percent: entry.percent,
          missing: streak.missing,
          incomplete: streak.incomplete,
          streak: { current: streak.current, longest: streak.longest },
        };
      });
      if (alive) setState({ rows: mapped, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, activities, scheduleHistory, recordsVersion]);

  return { ...state, period };
}


export type QuranAnalyticsState = {
  minutesByDay: { label: string; value: number }[];
  pages: number;
  ayat: number;
  minutes: number;
  sessions: number;
  daysRead: number;
  averageDailyPages: number;
  memorizedAyat: number;
  memorizationRanges: number;
  revisionsCompleted: number;
  revisionsDue: number;
  revisionsOverdue: number;
  period: ResolvedPeriod;
  loading: boolean;
};

/** Quran reading and memorization numbers for one period. */
export function useQuranAnalytics(preset: PeriodPreset): QuranAnalyticsState {
  const recordsVersion = useStore((s) => s.records);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);
  const [state, setState] = useState<Omit<QuranAnalyticsState, 'period' | 'loading'> & { loading: boolean }>({
    minutesByDay: [],
    pages: 0,
    ayat: 0,
    minutes: 0,
    sessions: 0,
    daysRead: 0,
    averageDailyPages: 0,
    memorizedAyat: 0,
    memorizationRanges: 0,
    revisionsCompleted: 0,
    revisionsDue: 0,
    revisionsOverdue: 0,
    loading: true,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(period.range);
      const reading = quranReadingStats(rows, period.range);
      const memo = memorizationTotals(rows);
      const revisions = revisionTotals(rows, period.range, todayKey);
      const byDay = new Map<string, number>();
      for (const record of rows.quran) {
        if (record.date < period.range.fromKey || record.date > period.range.toKey) continue;
        byDay.set(record.date, (byDay.get(record.date) ?? 0) + Math.max(0, record.minutes || 0));
      }
      const minutesByDay: { label: string; value: number }[] = [];
      let cursor = period.range.fromKey;
      let guard = 0;
      while (cursor <= period.range.toKey && guard < 400) {
        minutesByDay.push({ label: cursor.slice(8), value: byDay.get(cursor) ?? 0 });
        cursor = addDaysKey(cursor, 1);
        guard += 1;
      }
      if (alive) {
        setState({
          ...reading,
          minutesByDay,
          memorizedAyat: memo.memorizedAyat,
          memorizationRanges: memo.ranges,
          revisionsCompleted: revisions.completed,
          revisionsDue: revisions.due,
          revisionsOverdue: revisions.overdue,
          loading: false,
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, recordsVersion]);

  return { ...state, period };
}

export type AdhkarGroupStat = { key: string; labelKey: string; total: number; completedDays: number; percent: number; repetitions: number };

export type AdhkarAnalyticsState = {
  groups: AdhkarGroupStat[];
  repetitions: number;
  days: number;
  period: ResolvedPeriod;
  loading: boolean;
};

/** Adhkar completion per collection, from the saved dhikr sessions. */
export function useAdhkarAnalytics(preset: PeriodPreset): AdhkarAnalyticsState {
  const recordsVersion = useStore((s) => s.records);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);
  const [state, setState] = useState<{ groups: AdhkarGroupStat[]; repetitions: number; days: number; loading: boolean }>({
    groups: [],
    repetitions: 0,
    days: 0,
    loading: true,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(period.range);
      const result = adhkarGroupStats(rows, period.range, todayKey);
      if (alive) setState({ groups: result.groups, repetitions: result.repetitions, days: result.days, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, recordsVersion]);

  return { ...state, period };
}

export type FastingAnalyticsState = {
  stats: ReturnType<typeof fastingStats>;
  period: ResolvedPeriod;
  loading: boolean;
};

/** Fasting numbers for one period, confirmed records only. */
export function useFastingAnalytics(preset: PeriodPreset): FastingAnalyticsState {
  const recordsVersion = useStore((s) => s.records);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);
  const [state, setState] = useState<{ stats: ReturnType<typeof fastingStats>; loading: boolean }>({
    stats: { completed: 0, planned: 0, cancelled: 0, missed: 0, consistency: 0, byType: [] },
    loading: true,
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(period.range);
      const inRange = rows.fasting.filter((r) => r.date >= period.range.fromKey && r.date <= period.range.toKey);
      if (alive) setState({ stats: fastingStats(inRange, todayKey), loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [period, todayKey, recordsVersion]);

  return { ...state, period };
}


/** One report model for the daily, weekly, monthly or yearly report screen. */
export function useReport(scope: ReportScope) {
  const activities = useStore((s) => s.activities);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => scopePeriod(scope, todayKey), [scope, todayKey]);
  const [state, setState] = useState<{ report: ReportModel | null; loading: boolean }>({ report: null, loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(unionRange(period.range, period.previous));
      const report = buildReport({ rows, scope, todayKey });
      if (alive) setState({ report, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [scope, period, todayKey, activities, recordsVersion, prayersVersion]);

  return { ...state, period };
}


/** Rule-based insights over the last four weeks, compared with the four before. */
export function useInsights(windowDays = 28) {
  const activities = useStore((s) => s.activities);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const todayKey = dayKey(new Date());
  const [state, setState] = useState<{ insights: Insight[]; loading: boolean }>({ insights: [], loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const from = addDaysKey(todayKey, -(windowDays * 2 - 1));
      const rows = await loadAnalyticsRowsCached({ fromKey: from, toKey: todayKey });
      const insights = buildInsights({ rows, todayKey, windowDays });
      if (alive) setState({ insights, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [todayKey, windowDays, activities, recordsVersion, prayersVersion]);

  return state;
}


/** The consistency calendar for the last `days` days, one state per day. */
export function useHeatmap(category: HeatCategory, days: number) {
  const activities = useStore((s) => s.activities);
  const recordsVersion = useStore((s) => s.records);
  const prayersVersion = useStore((s) => s.prayers);
  const todayKey = dayKey(new Date());
  const range = useMemo(() => ({ fromKey: addDaysKey(todayKey, -(days - 1)), toKey: todayKey }), [todayKey, days]);
  const [state, setState] = useState<{ cells: ReturnType<typeof heatmapCells>; loading: boolean }>({ cells: [], loading: true });

  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await loadAnalyticsRowsCached(range);
      const cells = heatmapCells({ rows, range, category, todayKey });
      if (alive) setState({ cells, loading: false });
    })();
    return () => {
      alive = false;
    };
  }, [range, category, todayKey, activities, recordsVersion, prayersVersion]);

  return state;
}
