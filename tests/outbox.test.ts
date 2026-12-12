import test from 'node:test';
import assert from 'node:assert/strict';

import { collapsePending, failureStatement, inSendOrder, nextAttemptAt, queueStatement, retryDelayMs, sentStatement, withQueue } from '../src/sync/outbox';
import { noneProvider } from '../src/cloud/none';
import { CloudError, type SyncOp } from '../src/sync/types';

/**
 * The sync outbox and the "no backend configured" provider (Stage 6 Phase B).
 * The rules are pure, so the order, the collapsing and the retry policy are
 * checked here instead of being discovered on a device.
 */

function op(patch: Partial<SyncOp>): SyncOp {
  return {
    id: 'op1',
    entityType: 'daily_records',
    entityId: 'r1',
    op: 'upsert',
    payload: '{}',
    createdAt: '2026-12-12T08:00:00.000Z',
    retryCount: 0,
    status: 'pending',
    lastError: null,
    ...patch,
  };
}

test('Q1: operations are sent oldest first, never in reverse', () => {
  const a = op({ id: 'a', createdAt: '2026-12-12T08:00:00.000Z' });
  const b = op({ id: 'b', createdAt: '2026-12-12T07:59:00.000Z' });
  const c = op({ id: 'c', createdAt: '2026-12-12T08:01:00.000Z' });
  assert.deepEqual(inSendOrder([a, b, c]).map((o) => o.id), ['b', 'a', 'c']);
});

test('Q2: repeated edits of one row collapse to the last, a delete wins over an earlier edit', () => {
  const first = op({ id: 'a', createdAt: '2026-12-12T08:00:00.000Z' });
  const second = op({ id: 'b', createdAt: '2026-12-12T08:01:00.000Z' });
  const other = op({ id: 'c', entityId: 'r2', createdAt: '2026-12-12T08:02:00.000Z' });
  assert.deepEqual(collapsePending([first, second, other]).map((o) => o.id), ['b', 'c']);

  const del = op({ id: 'd', op: 'delete', createdAt: '2026-12-12T08:03:00.000Z' });
  assert.deepEqual(collapsePending([first, del]).map((o) => o.id), ['d']);

  // re-creating after a delete is a real change and must be kept
  const recreate = op({ id: 'e', createdAt: '2026-12-12T08:04:00.000Z' });
  assert.deepEqual(collapsePending([del, recreate]).map((o) => o.id), ['e']);
});

test('Q3: a failed operation backs off further each time and never waits forever', () => {
  assert.equal(retryDelayMs(0), 30_000);
  assert.ok(retryDelayMs(1) > retryDelayMs(0));
  assert.ok(retryDelayMs(3) > retryDelayMs(2));
  assert.equal(retryDelayMs(20), 3_600_000);
  const lastAttempt = Date.parse('2026-12-12T08:00:00.000Z');
  assert.equal(nextAttemptAt(op({ retryCount: 2 }), lastAttempt), lastAttempt + retryDelayMs(2));
});

test('Q4: queue statements match the columns sync_ops declares', () => {
  const queued = queueStatement(op({}));
  assert.match(queued.sql, /INSERT OR REPLACE INTO sync_ops/);
  assert.equal(queued.params.length, 9);
  const failed = failureStatement(op({ retryCount: 2 }), 'network');
  assert.deepEqual(failed.params, ['network', 'pending', 'op1']);
  // after ten attempts it stops retrying and says so
  assert.deepEqual(failureStatement(op({ retryCount: 9 }), 'network').params, ['network', 'failed', 'op1']);
  assert.deepEqual(sentStatement('op1').params, ['op1']);
});

test('Q5: with no backend configured every cloud call refuses clearly, and nothing pretends to work', async () => {
  assert.equal(noneProvider.id, 'none');
  assert.equal(await noneProvider.status(), 'unconfigured');
  await assert.rejects(() => noneProvider.auth.signIn('a@b.c', 'x'), (e: unknown) => e instanceof CloudError && e.code === 'UNCONFIGURED');
  await assert.rejects(() => noneProvider.store.push([op({})]), (e: unknown) => e instanceof CloudError && e.code === 'UNCONFIGURED');
  assert.equal(await noneProvider.auth.currentSession(), null);
  // signing out with nothing signed in is a no-op, not an error
  await noneProvider.auth.signOut();
});

test('Q6: a successful write queues exactly one operation, after the write landed', async () => {
  const order: string[] = [];
  const queued: SyncOp[] = [];
  const write = withQueue(
    async (row: { id: string; value: number }) => {
      order.push('write');
      return 'ok';
    },
    (row) => ({ table: 'daily_records', id: row.id, payload: row }),
    async (op) => {
      order.push('queue');
      queued.push(op);
    },
  );
  const result = await write({ id: 'r1', value: 2 });
  assert.equal(result, 'ok');
  assert.deepEqual(order, ['write', 'queue']);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].entityType, 'daily_records');
  assert.equal(queued[0].entityId, 'r1');
  assert.equal(queued[0].op, 'upsert');
  assert.equal(queued[0].status, 'pending');
  assert.deepEqual(JSON.parse(queued[0].payload!), { id: 'r1', value: 2 });
});

test('Q7: if the queue itself fails, the saved record still counts as saved', async () => {
  const write = withQueue(
    async () => 'saved',
    () => ({ table: 'prayer_records', id: 'p1' }),
    async () => {
      throw new Error('disk full');
    },
  );
  assert.equal(await write(), 'saved');
});

test('Q8: a delete is queued as a delete, not as an upsert', async () => {
  const queued: SyncOp[] = [];
  const write = withQueue(
    async (id: string) => id,
    (id) => ({ table: 'bookmarks', id, op: 'delete' as const }),
    async (op) => {
      queued.push(op);
    },
  );
  await write('b1');
  assert.equal(queued[0].op, 'delete');
  assert.equal(queued[0].payload, null);
});

test('Q9: a change the descriptor declines is not queued at all', async () => {
  let called = false;
  const write = withQueue(
    async () => 'ok',
    () => null,
    async () => {
      called = true;
    },
  );
  await write();
  assert.equal(called, false);
});
