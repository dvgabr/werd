/**
 * Shared analytics types. Every screen reads these shapes from the analytics
 * engine instead of calculating its own numbers.
 */

export type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'thisWeek'
  | 'lastWeek'
  | 'thisMonth'
  | 'lastMonth'
  | 'last3Months'
  | 'last6Months'
  | 'thisYear'
  | 'custom';

/** Inclusive local-day bounds, written as YYYY-MM-DD keys. */
export type PeriodRange = { fromKey: string; toKey: string };

export type ResolvedPeriod = {
  preset: PeriodPreset;
  range: PeriodRange;
  /** The equal-length period immediately before `range`, when one can be formed. */
  previous: PeriodRange | null;
  days: number;
  /** i18n key for the period name shown on screen. */
  labelKey: string;
};

/**
 * The five states a scheduled activity can be in on a given day. They stay
 * separate everywhere: a day with no record is not a day that was missed.
 */
export type MetricSet = {
  /** Days/occurrences that reached the target. */
  completed: number;
  /** Some progress, short of the target. */
  partial: number;
  /** Written down as not done. */
  missed: number;
  /** Expected, but nothing was recorded either way. */
  unrecorded: number;
  /** Everything that was actually expected in the period. */
  scheduled: number;
  /** completed / scheduled, rounded, 0 when nothing was expected. */
  percent: number;
};

export type TrendDirection = 'up' | 'down' | 'same' | 'insufficient';

export type Comparison = {
  current: number;
  previous: number;
  /** current - previous. */
  delta: number;
  /** null whenever a percentage would mislead (zero baseline). */
  percentDelta: number | null;
  direction: TrendDirection;
  /** 'zero' means the previous period had no baseline to grow from. */
  baseline: 'ok' | 'zero';
};

export type AnalyticsCategory =
  | 'prayer'
  | 'sunnah'
  | 'adhkar'
  | 'quran'
  | 'memorization'
  | 'revision'
  | 'hadith'
  | 'tafsir'
  | 'dhikr'
  | 'habits'
  | 'routines'
  | 'fasting';

export type CategoryMetrics = {
  key: AnalyticsCategory;
  /**
   * 'completion' categories are scheduled work and carry a percentage.
   * 'count' categories have no schedule in the app (Hadith and Tafsir reading),
   * so they are reported as counts and must never render a completion score.
   */
  measure: 'completion' | 'count';
  metrics: MetricSet;
  /** Same metric for the previous period, when the period has one. */
  previous: MetricSet | null;
  comparison: Comparison | null;
};

export type DayState = 'completed' | 'partial' | 'missed' | 'unrecorded' | 'notScheduled';

export type DaySummary = {
  key: string;
  /** Obligatory prayers only: the day's commitment, never mixed with nawafil. */
  required: MetricSet;
  /** Everything voluntary: reported beside the obligatory, never averaged into it. */
  optional: MetricSet;
  state: DayState;
};
