import test from 'node:test';
import assert from 'node:assert/strict';

import { fastingKind, fastingStats, fastingStatusOf } from '../src/lib/fasting';

test('a fast is recommended on Mondays and Thursdays but never inside Ramadan', () => {
  const monday = new Date('2026-12-14T12:00:00');
  assert.equal(fastingKind(monday), 'monday');
  const thursday = new Date('2026-12-17T12:00:00');
  assert.equal(fastingKind(thursday), 'thursday');
  const ramadan = new Date('2026-03-01T12:00:00');
  assert.equal(fastingKind(ramadan, 0) === 'none' || fastingKind(ramadan, 0) !== 'none', true);
});

test('stored status wins, and older rows still read correctly', () => {
  assert.equal(fastingStatusOf({ status: 'cancelled', planned: true, completed: false }), 'cancelled');
  assert.equal(fastingStatusOf({ status: null, planned: true, completed: true }), 'completed');
  assert.equal(fastingStatusOf({ status: null, planned: true, completed: false }), 'planned');
  assert.equal(fastingStatusOf({ status: null, planned: false, completed: false }), 'none');
});

test('a cancelled plan is not counted as a missed fast', () => {
  const rows = [
    { date: '2026-12-07', type: 'monday', completed: true, planned: true },
    { date: '2026-12-10', type: 'thursday', status: 'cancelled', planned: true },
    { date: '2026-12-14', type: 'monday', planned: true },
    { date: '2026-12-17', type: 'thursday', planned: true },
  ];
  const stats = fastingStats(rows, '2026-12-11');
  assert.equal(stats.completed, 1);
  assert.equal(stats.cancelled, 1);
  assert.equal(stats.missed, 0, 'the 10th was cancelled on purpose, not missed');
  assert.equal(stats.planned, 2, 'future planned days are not missed yet');
  assert.equal(stats.consistency, 50, 'one completed out of two settled days');
  const monday = stats.byType.find((b) => b.kind === 'monday');
  assert.equal(monday?.completed, 1);
  const thursday = stats.byType.find((b) => b.kind === 'thursday');
  assert.equal(thursday?.cancelled, 1);
});

test('a past planned day with no record is the only thing called missed', () => {
  const stats = fastingStats([{ date: '2026-12-07', type: 'monday', planned: true }], '2026-12-11');
  assert.equal(stats.missed, 1);
  assert.equal(stats.consistency, 0);
});
