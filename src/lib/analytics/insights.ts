import { addDaysKey } from '../habits';
import { adhkarGroupStats } from './adhkar';
import { categoryMetrics, habitRates, type AnalyticsRows } from './engine';
import { compareValues } from './metrics';
import type { AnalyticsCategory, PeriodRange } from './types';

export type InsightConfidence = 'high' | 'medium' | 'low';

export type Insight = {
  /** Stable across rebuilds, so the same observation is not repeated. */
  id: string;
  kind: 'consistency' | 'trend' | 'suggestion';
  /** Category the observation is about, when it is about one. */
  category: AnalyticsCategory | null;
  titleKey: string;
  bodyKey: string;
  vars: Record<string, string | number>;
  /** The numbers the insight rests on, shown under it. */
  evidence: { labelKey: string; value: string }[];
  confidence: InsightConfidence;
  actionKey?: string;
};

const MIN_DAYS = 7;
const MIN_EVIDENCE_DAYS = 5;
const MAX_INSIGHTS = 6;

function range(fromKey: string, toKey: string): PeriodRange {
  return { fromKey, toKey };
}

function lastDays(todayKey: string, days: number): PeriodRange {
  return range(addDaysKey(todayKey, -(days - 1)), todayKey);
}

function confidenceFor(scheduled: number, days: number): InsightConfidence {
  const ratio = days ? scheduled / days : 0;
  if (days >= 21 && ratio >= 0.8) return 'high';
  if (days >= 14 && ratio >= 0.6) return 'medium';
  return 'low';
}

const CATEGORIES: { key: AnalyticsCategory; labelKey: string }[] = [
  { key: 'prayer', labelKey: 'analytics.category.prayer' },
  { key: 'quran', labelKey: 'analytics.category.quran' },
  { key: 'adhkar', labelKey: 'analytics.category.adhkar' },
  { key: 'sunnah', labelKey: 'analytics.category.sunnah' },
  { key: 'habits', labelKey: 'analytics.category.habits' },
  { key: 'routines', labelKey: 'analytics.category.routines' },
  { key: 'fasting', labelKey: 'analytics.category.fasting' },
];

/**
 * Deterministic, rule-based insights. No external model, no scores of a
 * person's worship, no blame: each insight states what the records show, how
 * strong the evidence is, and only then offers an optional action.
 */
export function buildInsights(args: { rows: AnalyticsRows; todayKey: string; windowDays?: number }): Insight[] {
  const { rows, todayKey } = args;
  const windowDays = args.windowDays ?? 28;
  const current = lastDays(todayKey, windowDays);
  const previous = range(addDaysKey(current.fromKey, -windowDays), addDaysKey(current.fromKey, -1));
  const out: Insight[] = [];

  for (const category of CATEGORIES) {
    const now = categoryMetrics(rows, category.key, current, todayKey);
    const before = categoryMetrics(rows, category.key, previous, todayKey);
    // Not enough evidence: silence is better than a guess.
    if (now.scheduled < MIN_EVIDENCE_DAYS) continue;

    const comparison = compareValues(now.completed, before.completed);
    const meaningful = before.scheduled >= MIN_EVIDENCE_DAYS && comparison.baseline === 'ok' && Math.abs(comparison.delta) >= 3;
    if (meaningful) {
      out.push({
        id: `trend:${category.key}:${comparison.direction}`,
        kind: 'trend',
        category: category.key,
        titleKey: `analytics.insight.trend.${comparison.direction}.title`,
        bodyKey: `analytics.insight.trend.${comparison.direction}.body`,
        vars: {
          category: category.labelKey,
          current: now.completed,
          previous: before.completed,
          percent: Math.abs(comparison.percentDelta ?? 0),
        },
        evidence: [
          { labelKey: 'analytics.insight.evidence.current', value: `${now.completed} / ${now.scheduled}` },
          { labelKey: 'analytics.insight.evidence.previous', value: `${before.completed} / ${before.scheduled}` },
          { labelKey: 'analytics.insight.evidence.window', value: String(windowDays) },
        ],
        confidence: confidenceFor(now.scheduled + before.scheduled, windowDays * 2),
      });
      continue;
    }

    const percent = now.percent;
    if (now.scheduled >= MIN_DAYS && percent >= 70) {
      out.push({
        id: `consistency:strong:${category.key}`,
        kind: 'consistency',
        category: category.key,
        titleKey: 'analytics.insight.consistency.strong.title',
        bodyKey: 'analytics.insight.consistency.strong.body',
        vars: { category: category.labelKey, completed: now.completed, scheduled: now.scheduled, percent },
        evidence: [
          { labelKey: 'analytics.insight.evidence.current', value: `${now.completed} / ${now.scheduled}` },
          { labelKey: 'analytics.insight.evidence.unrecorded', value: String(now.unrecorded) },
        ],
        confidence: confidenceFor(now.scheduled, windowDays),
      });
    } else if (now.scheduled >= MIN_DAYS && percent > 0 && percent <= 40) {
      out.push({
        id: `consistency:low:${category.key}`,
        kind: 'suggestion',
        category: category.key,
        titleKey: 'analytics.insight.consistency.low.title',
        bodyKey: 'analytics.insight.consistency.low.body',
        vars: { category: category.labelKey, completed: now.completed, scheduled: now.scheduled, percent },
        evidence: [
          { labelKey: 'analytics.insight.evidence.current', value: `${now.completed} / ${now.scheduled}` },
          { labelKey: 'analytics.insight.evidence.unrecorded', value: String(now.unrecorded) },
        ],
        confidence: confidenceFor(now.scheduled, windowDays),
        actionKey: 'analytics.insight.consistency.low.action',
      });
    }
  }

  // Revision backlog: overdue reviews are a fact, not a judgement.
  const overdue = rows.reviews.filter((r) => !r.completedAt && r.scheduledAt.slice(0, 10) < todayKey).length;
  if (overdue >= 3) {
    out.push({
      id: 'revision:overdue',
      kind: 'suggestion',
      category: 'revision',
      titleKey: 'analytics.insight.revision.overdue.title',
      bodyKey: 'analytics.insight.revision.overdue.body',
      vars: { count: overdue },
      evidence: [{ labelKey: 'analytics.insight.evidence.overdue', value: String(overdue) }],
      confidence: overdue >= 7 ? 'high' : 'medium',
      actionKey: 'analytics.insight.revision.overdue.action',
    });
  }

  // A habit with too few scheduled days is never called failing.
  for (const habit of habitRates(rows, current, todayKey)) {
    if (habit.scheduled < MIN_EVIDENCE_DAYS) continue;
    if (habit.percent >= 70) {
      out.push({
        id: `habit:strong:${habit.activity.id}`,
        kind: 'consistency',
        category: 'habits',
        titleKey: 'analytics.insight.habit.strong.title',
        bodyKey: 'analytics.insight.habit.strong.body',
        vars: { habit: habit.activity.titleAr, completed: habit.completed, scheduled: habit.scheduled },
        evidence: [{ labelKey: 'analytics.insight.evidence.current', value: `${habit.completed} / ${habit.scheduled}` }],
        confidence: confidenceFor(habit.scheduled, windowDays),
      });
    }
  }

  // Adhkar: morning versus evening, only when both have enough days.
  const adhkar = adhkarGroupStats(rows, current, todayKey);
  const morning = adhkar.groups.find((g) => g.key === 'morning');
  const evening = adhkar.groups.find((g) => g.key === 'evening');
  if (morning && evening && adhkar.days >= MIN_EVIDENCE_DAYS) {
    const gap = morning.completedDays - evening.completedDays;
    if (Math.abs(gap) >= 3) {
      const ahead = gap > 0 ? 'morning' : 'evening';
      const behind = gap > 0 ? 'evening' : 'morning';
      out.push({
        id: `adhkar:gap:${ahead}`,
        kind: 'consistency',
        category: 'adhkar',
        titleKey: 'analytics.insight.adhkar.gap.title',
        bodyKey: 'analytics.insight.adhkar.gap.body',
        vars: {
          ahead: ahead === 'morning' ? 'adhkar.morning' : 'adhkar.evening',
          behind: behind === 'morning' ? 'adhkar.morning' : 'adhkar.evening',
          aheadDays: ahead === 'morning' ? morning.completedDays : evening.completedDays,
          behindDays: behind === 'morning' ? morning.completedDays : evening.completedDays,
          days: adhkar.days,
        },
        evidence: [
          { labelKey: 'adhkar.morning', value: `${morning.completedDays} / ${adhkar.days}` },
          { labelKey: 'adhkar.evening', value: `${evening.completedDays} / ${adhkar.days}` },
        ],
        confidence: confidenceFor(adhkar.days, adhkar.days),
      });
    }
  }

  const order: Record<InsightConfidence, number> = { high: 0, medium: 1, low: 2 };
  const seen = new Set<string>();
  return out
    .filter((insight) => {
      if (seen.has(insight.id)) return false;
      seen.add(insight.id);
      return true;
    })
    .sort((a, b) => order[a.confidence] - order[b.confidence])
    .slice(0, MAX_INSIGHTS);
}
