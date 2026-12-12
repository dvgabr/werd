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

test('D6: startup only freezes the days that are not covered yet', async () => {
  const { daysToBackfill } = await import('../src/lib/snapshot-backfill');
  const first = daysToBackfill({ through: null, today: '2026-12-12', days: 3 });
  assert.deepEqual(first, ['2026-12-11', '2026-12-10', '2026-12-09']);
  const next = daysToBackfill({ through: '2026-12-11', today: '2026-12-12', days: 3 });
  assert.deepEqual(next, [], 'nothing new to do on the same day');
  const tomorrow = daysToBackfill({ through: '2026-12-11', today: '2026-12-13', days: 3 });
  assert.deepEqual(tomorrow, ['2026-12-12'], 'one new day after midnight');
});

test('D7: failures are classified once, and every screen shows the same sentence', async () => {
  const { classifyError, errorMessageKey } = await import('../src/lib/errors');
  const { CloudError } = await import('../src/sync/types');
  const { BackupError } = await import('../src/db/backup-format');

  assert.equal(classifyError(new CloudError('NETWORK')), 'network');
  assert.equal(classifyError(new CloudError('NO_SESSION')), 'auth');
  assert.equal(classifyError(new CloudError('INVALID_CREDENTIALS')), 'auth');
  assert.equal(classifyError(new CloudError('UNCONFIGURED')), 'unconfigured');
  assert.equal(errorMessageKey('unconfigured'), 'account.notConfigured');
  assert.equal(classifyError(new BackupError('CHECKSUM_MISMATCH')), 'validation');
  assert.equal(classifyError(new Error('database or disk is full')), 'storage');
  assert.equal(classifyError(new Error('SQLITE_BUSY: database is locked')), 'database');
  assert.equal(classifyError(new Error('Network request failed')), 'network');
  assert.equal(classifyError(new Error('Unexpected token in JSON')), 'validation');
  assert.equal(classifyError('weird'), 'unknown');

  assert.equal(errorMessageKey('network'), 'err.network');
  assert.equal(errorMessageKey('unknown'), 'err.unknown');
});
