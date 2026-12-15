import test from 'node:test';
import assert from 'node:assert/strict';

import { memoAccuracy, nextIntervalDays, STRONG_QUALITY } from '../src/lib/memo-report';
import type { Memorization, MemorizationReview } from '../src/types';

const memo = (id: string, surah: number): Memorization => ({
  id,
  surah,
  ayahStart: 1,
  ayahEnd: 7,
  kind: 'new',
  quality: null,
  lastReview: null,
  nextReview: null,
  createdAt: '2026-11-01T08:00:00.000Z',
  notes: null,
  difficulty: null,
  durationMinutes: 0,
  type: 'new',
});

const review = (id: string, memorizationId: string, scheduled: string, completed: string | null, quality: number | null): MemorizationReview => ({
  id,
  memorizationId,
  scheduledAt: `${scheduled}T06:00:00.000Z`,
  completedAt: completed ? `${completed}T09:00:00.000Z` : null,
  quality,
  notes: null,
});

const memorization = [memo('m1', 2), memo('m2', 36)];

test('R1: no reviews reports no average rather than a zero', () => {
  const report = memoAccuracy([], memorization, { today: '2026-12-15', windowDays: 30 });
  assert.equal(report.reviews, 0);
  assert.equal(report.graded, 0);
  assert.equal(report.average, null);
  assert.equal(report.accuracyPercent, 0);
  assert.equal(report.missed, 0);
  assert.ok(report.weakSurahs.length === 0);
});

test('R2: accuracy is strong reviews over graded reviews, never over all reviews', () => {
  const reviews = [
    review('a', 'm1', '2026-12-10', '2026-12-10', 5),
    review('b', 'm1', '2026-12-11', '2026-12-11', 4),
    review('c', 'm2', '2026-12-12', '2026-12-12', 2),
    // Completed without a self-assessment: counted as a review, never as strong.
    review('d', 'm2', '2026-12-13', '2026-12-13', null),
  ];
  const report = memoAccuracy(reviews, memorization, { today: '2026-12-15', windowDays: 30 });
  assert.equal(report.reviews, 4);
  assert.equal(report.graded, 3);
  assert.equal(report.strong, 2);
  assert.equal(report.accuracyPercent, 66.7);
  assert.equal(report.average, 3.7);
  assert.equal(STRONG_QUALITY, 4);
});

test('R3: reviews outside the window are left out', () => {
  const reviews = [
    review('old', 'm1', '2026-10-01', '2026-10-01', 5),
    review('new', 'm1', '2026-12-14', '2026-12-14', 3),
  ];
  const report = memoAccuracy(reviews, memorization, { today: '2026-12-15', windowDays: 7 });
  assert.equal(report.reviews, 1);
  assert.equal(report.average, 3);
});

test('R4: a review that came due and was never done is counted as missed', () => {
  const reviews = [
    review('due', 'm1', '2026-12-14', null, null),
    review('later', 'm2', '2026-12-20', null, null),
    review('done', 'm1', '2026-12-13', '2026-12-13', 5),
  ];
  const report = memoAccuracy(reviews, memorization, { today: '2026-12-15', windowDays: 7 });
  assert.equal(report.missed, 1, 'only the due one counts, not the future one');
});

test('R5: weeks are buckets of seven days, oldest first, ending today', () => {
  const reviews = [
    review('a', 'm1', '2026-12-15', '2026-12-15', 5),
    review('b', 'm1', '2026-12-08', '2026-12-08', 2),
  ];
  const report = memoAccuracy(reviews, memorization, { today: '2026-12-15', windowDays: 14 });
  assert.equal(report.weeks.length, 2);
  assert.deepEqual(report.weeks.map((w) => w.to), ['2026-12-08', '2026-12-15']);
  assert.equal(report.weeks[0].accuracyPercent, 0);
  assert.equal(report.weeks[1].accuracyPercent, 100);
  assert.equal(report.weeks[1].reviews, 1);
});

test('R6: the weakest surahs come first', () => {
  const reviews = [
    review('a', 'm1', '2026-12-10', '2026-12-10', 2),
    review('b', 'm2', '2026-12-11', '2026-12-11', 5),
    review('c', 'm1', '2026-12-12', '2026-12-12', 3),
  ];
  const report = memoAccuracy(reviews, memorization, { today: '2026-12-15', windowDays: 30 });
  assert.equal(report.weakSurahs.length, 1, 'a surah graded 5 is not weak');
  assert.equal(report.weakSurahs[0].surah, 2);
  assert.equal(report.weakSurahs[0].average, 2.5);
});

test('R7: the next review interval follows the grade', () => {
  assert.equal(nextIntervalDays(0), 1);
  assert.equal(nextIntervalDays(2), 1);
  assert.equal(nextIntervalDays(3), 3);
  assert.equal(nextIntervalDays(4), 7);
  assert.equal(nextIntervalDays(5), 14);
});
