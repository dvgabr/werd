import test from 'node:test';
import assert from 'node:assert/strict';

import { RESCHEDULE_MAX_AGE_MS, rolloverDecision } from '../src/lib/day-rollover';
import { writeFailureKind } from '../src/lib/write-errors';

/**
 * Day rollover and write failures (Stage 6 Phase A). Both rules used to be
 * missing entirely: the app never noticed midnight, and a failed write looked
 * exactly like a saved one.
 */

const NOW = Date.parse('2026-12-12T09:00:00.000Z');

test('D1: a new day reloads the records and re-plans the reminders', () => {
  const d = rolloverDecision({ date: '2026-12-11', todayKey: '2026-12-12', lastRun: new Date(NOW - 60000).toISOString(), now: NOW });
  assert.deepEqual(d, { reload: true, reschedule: true });
});

test('D2: the same day with a fresh plan does nothing', () => {
  const d = rolloverDecision({ date: '2026-12-12', todayKey: '2026-12-12', lastRun: new Date(NOW - 60000).toISOString(), now: NOW });
  assert.deepEqual(d, { reload: false, reschedule: false });
});

test('D3: a plan older than six hours is refreshed without reloading the day', () => {
  const d = rolloverDecision({
    date: '2026-12-12',
    todayKey: '2026-12-12',
    lastRun: new Date(NOW - RESCHEDULE_MAX_AGE_MS - 1000).toISOString(),
    now: NOW,
  });
  assert.deepEqual(d, { reload: false, reschedule: true });
});

test('D4: never planned counts as stale, and a broken timestamp does not crash it', () => {
  assert.equal(rolloverDecision({ date: '2026-12-12', todayKey: '2026-12-12', lastRun: null, now: NOW }).reschedule, true);
  assert.equal(rolloverDecision({ date: '2026-12-12', todayKey: '2026-12-12', lastRun: 'not-a-date', now: NOW }).reschedule, true);
});

test('D5: a failed write is described as space, busy, or general, never as the raw error', () => {
  assert.equal(writeFailureKind(new Error('database or disk is full')), 'WRITE_DISK_FULL');
  assert.equal(writeFailureKind(new Error('database is locked')), 'WRITE_BUSY');
  assert.equal(writeFailureKind(new Error('SQLITE_BUSY: another statement')), 'WRITE_BUSY');
  assert.equal(writeFailureKind(new Error('constraint failed')), 'WRITE_FAILED');
  assert.equal(writeFailureKind('something odd'), 'WRITE_FAILED');
});
