import test from 'node:test';
import assert from 'node:assert/strict';

import { keyOf, planApply } from '../src/sync/apply';
import type { LocalState } from '../src/sync/conflicts';
import type { RemoteChange } from '../src/sync/types';

/**
 * Turning a pull into a write plan (Stage 6 Phase D). The point of these tests is
 * that nothing is written for a row a person has to decide about, and that a
 * remote delete is applied as a tombstone rather than a row that disappears.
 */

const local = (patch: Partial<LocalState> = {}): LocalState => ({ rev: 1, updatedAt: '2026-12-12T08:00:00Z', deletedAt: null });
const change = (patch: Partial<RemoteChange> = {}): RemoteChange => ({
  entityType: 'daily_records',
  entityId: 'r1',
  op: 'upsert',
  payload: '{}',
  updatedAt: '2026-12-12T09:00:00Z',
  rev: 2,
  ...patch,
});

test('X1: a newer remote row is written locally, an older one is left alone', () => {
  const map = new Map([[keyOf('daily_records', 'r1'), local()]]);
  const plan = planApply({ local: map, changes: [change()] });
  assert.equal(plan.write.length, 1);
  assert.equal(plan.write[0].deleted, false);

  const older = planApply({ local: map, changes: [change({ rev: 0, updatedAt: '2026-12-11T09:00:00Z' })] });
  assert.equal(older.write.length, 0);
  assert.equal(older.unchanged, 1);
});

test('X2: a row this device never had is taken as is', () => {
  const plan = planApply({ local: new Map(), changes: [change()] });
  assert.equal(plan.write.length, 1);
});

test('X3: a remote delete is applied as a tombstone, not as a missing row', () => {
  const map = new Map([[keyOf('daily_records', 'r1'), local()]]);
  const plan = planApply({ local: map, changes: [change({ op: 'delete', rev: 3, updatedAt: '2026-12-12T10:00:00Z' })] });
  assert.equal(plan.write.length, 1);
  assert.equal(plan.write[0].deleted, true);
});

test('X4: a real disagreement is neither written nor dropped, it waits for the user', () => {
  const map = new Map([
    [keyOf('activities', 'a1'), { rev: 2, updatedAt: '2026-12-12T10:00:00Z', deletedAt: null }],
  ]);
  const plan = planApply({
    local: map,
    changes: [change({ entityType: 'activities', entityId: 'a1', rev: 3, updatedAt: '2026-12-12T10:00:00Z' })],
  });
  assert.equal(plan.write.length, 0);
  assert.equal(plan.conflicts.length, 1);
  assert.equal(plan.conflicts[0].change.entityId, 'a1');
});

test('X5: an edit made after a remote delete is a disagreement, not a silent deletion', () => {
  const map = new Map([
    [keyOf('daily_records', 'r1'), { rev: 5, updatedAt: '2026-12-20T10:00:00Z', deletedAt: null }],
  ]);
  const plan = planApply({ local: map, changes: [change({ op: 'delete', rev: 6, updatedAt: '2026-12-12T10:00:00Z' })] });
  assert.equal(plan.conflicts.length, 1);
  assert.equal(plan.write.length, 0);
});

test('X6: an automatic sync waits at least fifteen minutes between passes', async () => {
  const { shouldAutoSync } = await import('../src/sync/auto-policy');
  const now = Date.parse('2026-12-12T10:00:00Z');
  assert.equal(shouldAutoSync(null, now), true, 'never synced counts as due');
  assert.equal(shouldAutoSync('2026-12-12T09:50:00Z', now), false);
  assert.equal(shouldAutoSync('2026-12-12T09:40:00Z', now), true);
  assert.equal(shouldAutoSync('garbage', now), true);
});

test('X7: the queue moves the moment the network returns', async () => {
  const { isOnline } = await import('../src/sync/network-state');
  assert.equal(isOnline({ isConnected: true, isInternetReachable: true }), true);
  assert.equal(isOnline({ isConnected: true, isInternetReachable: null }), true, 'unknown reachability still counts as online');
  assert.equal(isOnline({ isConnected: true, isInternetReachable: false }), false, 'connected to a network with no internet is offline');
  assert.equal(isOnline({ isConnected: false, isInternetReachable: null }), false);
  assert.equal(isOnline({ isConnected: null, isInternetReachable: true }), false);
});

test('X8: a change of timezone is noticed, and a first run is not a change', async () => {
  const { currentOffsetMinutes, timezoneChanged } = await import('../src/lib/timezone-watch');
  assert.equal(timezoneChanged(null, 120), false, 'the first run records the zone, it is not a change');
  assert.equal(timezoneChanged(120, 120), false);
  assert.equal(timezoneChanged(120, 180), true);
  const offset = currentOffsetMinutes(new Date('2026-12-12T10:00:00Z'));
  assert.equal(typeof offset, 'number');
});
