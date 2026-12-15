import type { Memorization, MemorizationReview } from '../types';

/** A review at this quality or above counts as a strong one. */
export const STRONG_QUALITY = 4;

export type MemoWeek = {
  /** First day of the bucket, oldest first. */
  from: string;
  to: string;
  reviews: number;
  strong: number;
  /** Strong reviews as a percentage of the graded ones, one decimal. */
  accuracyPercent: number;
};

export type MemoSurahAccuracy = {
  surah: number;
  reviews: number;
  average: number;
};

export type MemoAccuracy = {
  windowDays: number;
  /** Completed reviews inside the window. */
  reviews: number;
  /** Those that carry a self-assessment. */
  graded: number;
  /** Average self-assessment, 0 to 5, one decimal; null when nothing is graded. */
  average: number | null;
  strong: number;
  /** Strong reviews as a percentage of the graded ones, one decimal. */
  accuracyPercent: number;
  /** Reviews that were due inside the window and never completed. */
  missed: number;
  weeks: MemoWeek[];
  /** Surahs whose reviews scored lowest, worst first. */
  weakSurahs: MemoSurahAccuracy[];
};

const round1 = (value: number): number => Math.round(value * 10) / 10;
const dayOf = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');

function shiftDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * How accurate the memorisation has been lately, from the self-assessment he
 * gives after each review. Everything is measured over a window of days ending
 * today, and nothing is filled in: a review without a grade is counted as a
 * review but never as a strong one, and a window with no grades reports no
 * average rather than a zero.
 */
export function memoAccuracy(
  reviews: MemorizationReview[],
  memorization: Memorization[],
  options: { today: string; windowDays?: number; strongAt?: number },
): MemoAccuracy {
  const windowDays = Math.max(1, Math.round(options.windowDays ?? 30));
  const strongAt = options.strongAt ?? STRONG_QUALITY;
  const today = options.today;
  const from = shiftDays(today, -(windowDays - 1));

  const completed = reviews.filter((r) => {
    const day = dayOf(r.completedAt);
    return day >= from && day <= today;
  });
  // A stored grade can come back as a numeric string, so it is read as a number
  // rather than trusted to be one.
  const gradeOf = (review: MemorizationReview): number | null => {
    if (review.quality === null || review.quality === undefined) return null;
    const value = Number(review.quality);
    return Number.isFinite(value) ? value : null;
  };
  const graded = completed.filter((r) => gradeOf(r) !== null);
  const strong = graded.filter((r) => (gradeOf(r) as number) >= strongAt);
  const sum = graded.reduce((total, r) => total + (gradeOf(r) as number), 0);
  const missed = reviews.filter((r) => {
    const due = dayOf(r.scheduledAt);
    return !r.completedAt && due >= from && due <= today;
  }).length;

  // Buckets of seven days counting back from today, oldest first.
  const weeks: MemoWeek[] = [];
  for (let end = 0; end < windowDays; end += 7) {
    const to = shiftDays(today, -end);
    const start = shiftDays(to, -6);
    const inBucket = completed.filter((r) => {
      const day = dayOf(r.completedAt);
      return day >= start && day <= to;
    });
    const bucketGraded = inBucket.filter((r) => gradeOf(r) !== null);
    const bucketStrong = bucketGraded.filter((r) => (gradeOf(r) as number) >= strongAt);
    weeks.unshift({
      from: start,
      to,
      reviews: inBucket.length,
      strong: bucketStrong.length,
      accuracyPercent: bucketGraded.length ? round1((bucketStrong.length / bucketGraded.length) * 100) : 0,
    });
  }

  const surahOf = new Map(memorization.map((m) => [m.id, m.surah]));
  const perSurah = new Map<number, { total: number; count: number }>();
  for (const review of graded) {
    const surah = surahOf.get(review.memorizationId);
    if (!surah) continue;
    const row = perSurah.get(surah) ?? { total: 0, count: 0 };
    row.total += gradeOf(review) as number;
    row.count += 1;
    perSurah.set(surah, row);
  }
  const weakSurahs = [...perSurah.entries()]
    .map(([surah, row]) => ({ surah, reviews: row.count, average: round1(row.total / row.count) }))
    // A surah he grades well is not a weak one, however few reviews it has.
    .filter((row) => row.average < strongAt)
    .sort((a, b) => (a.average === b.average ? b.reviews - a.reviews : a.average - b.average))
    .slice(0, 3);

  return {
    windowDays,
    reviews: completed.length,
    graded: graded.length,
    average: graded.length ? round1(sum / graded.length) : null,
    strong: strong.length,
    accuracyPercent: graded.length ? round1((strong.length / graded.length) * 100) : 0,
    missed,
    weeks,
    weakSurahs,
  };
}

/** The grade he gives himself, in words, for the self-assessment buttons. */
export const QUALITY_LABELS: { quality: number; key: string }[] = [
  { quality: 0, key: 'memo.quality.none' },
  { quality: 2, key: 'memo.quality.weak' },
  { quality: 3, key: 'memo.quality.ok' },
  { quality: 4, key: 'memo.quality.good' },
  { quality: 5, key: 'memo.quality.firm' },
];

/** Days until the next review for a given grade, matching the store's spacing. */
export function nextIntervalDays(quality: number): number {
  if (quality <= 2) return 1;
  if (quality === 3) return 3;
  if (quality === 4) return 7;
  return 14;
}
