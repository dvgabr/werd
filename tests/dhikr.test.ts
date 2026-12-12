import test from 'node:test';
import assert from 'node:assert/strict';

import { clampCount, groupCompleted, nextDhikrSession, normalizeTarget } from '../src/lib/dhikr';
import type { DhikrSession } from '../src/types';

const NOW = '2026-12-11T09:00:00.000Z';

function session(patch: Partial<DhikrSession> = {}): DhikrSession {
  return { id: 'd1', dhikrId: 'subhan', date: '2026-12-11', count: 0, target: 33, completedAt: null, ...patch };
}

test('the dhikr counter never goes negative and rounds to a whole number', () => {
  assert.equal(clampCount(-5, 33), 0);
  assert.equal(clampCount(12.4, 33), 12);
  assert.equal(clampCount(Number.NaN, 33), 0);
  assert.equal(clampCount(40, 33), 40, 'going past the target is allowed, it is the user tapping');
});

test('reaching the target stamps completion and lowering the count clears it', () => {
  const first = nextDhikrSession({ existing: undefined, id: 'new-id', dhikrId: 'subhan', date: '2026-12-11', count: 33, target: 33, nowIso: NOW });
  assert.equal(first.count, 33);
  assert.equal(first.completedAt, NOW);
  assert.equal(first.id, 'new-id');

  const lowered = nextDhikrSession({ existing: first, id: 'other', dhikrId: 'subhan', date: '2026-12-11', count: 10, target: 33, nowIso: '2026-12-11T10:00:00.000Z' });
  assert.equal(lowered.count, 10);
  assert.equal(lowered.id, 'new-id', 'the same day keeps its row');
  assert.equal(lowered.completedAt, null, 'lowering the count below the target un-completes it, matching the group counter');

  const below = nextDhikrSession({ existing: session(), id: 'x', dhikrId: 'subhan', date: '2026-12-11', count: 5, target: 33, nowIso: NOW });
  assert.equal(below.completedAt, null, 'below the target is not complete');
});

test('the group activity counts only dhikr that reached their target', () => {
  const ids = new Set(['a', 'b', 'c']);
  const sessions: Record<string, DhikrSession> = {
    a: session({ id: '1', dhikrId: 'a', count: 33, target: 33 }),
    b: session({ id: '2', dhikrId: 'b', count: 32, target: 33 }),
    c: session({ id: '3', dhikrId: 'c', count: 3, target: 3 }),
    other: session({ id: '4', dhikrId: 'other', count: 100, target: 100 }),
  };
  assert.equal(groupCompleted(ids, sessions), 2);
  assert.equal(groupCompleted(new Set(), sessions), 0);
});

test('a changed activity target is always a positive whole number', () => {
  assert.equal(normalizeTarget(0), 1);
  assert.equal(normalizeTarget(-3), 1);
  assert.equal(normalizeTarget(Number.NaN), 1);
  assert.equal(normalizeTarget(7.6), 8);
  assert.equal(normalizeTarget(3), 3);
});
