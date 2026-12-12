/**
 * The local outbox (Stage 6 Phase B/D).
 *
 * Every local change is queued as an operation. The rules live here, free of any
 * database or network import, so they can be tested directly: what order the
 * queue is drained in, how repeated edits of the same row collapse, and when a
 * failed operation is worth retrying.
 */
import type { SyncOp, SyncOpKind } from './types';

/** Newest first is wrong for a queue: a create must reach the server before its update. */
export function inSendOrder(ops: SyncOp[]): SyncOp[] {
  return [...ops].sort((a, b) => {
    const t = a.createdAt.localeCompare(b.createdAt);
    return t !== 0 ? t : a.id.localeCompare(b.id);
  });
}

/**
 * Collapses repeated edits of the same row into the last one, which is what the
 * server would end up with anyway. A delete always wins over an earlier upsert;
 * an upsert after a delete is a real re-create and is kept.
 */
export function collapsePending(ops: SyncOp[]): SyncOp[] {
  const ordered = inSendOrder(ops);
  const lastIndex = new Map<string, number>();
  ordered.forEach((op, i) => lastIndex.set(`${op.entityType}:${op.entityId}`, i));
  return ordered.filter((op, i) => lastIndex.get(`${op.entityType}:${op.entityId}`) === i);
}

/** Exponential backoff, capped: 30s, 2m, 8m, 32m, then hourly. */
export function retryDelayMs(retryCount: number): number {
  const base = 30_000;
  const step = Math.min(Math.max(retryCount, 0), 5);
  return Math.min(base * 4 ** step, 3_600_000);
}

/** When an operation that last failed at `lastAttempt` may be tried again. */
export function nextAttemptAt(op: SyncOp, lastAttempt: number): number {
  return lastAttempt + retryDelayMs(op.retryCount);
}

export type QueueStatement = { sql: string; params: unknown[] };

/** The insert that queues one operation, with the columns `sync_ops` declares. */
export function queueStatement(op: SyncOp): QueueStatement {
  return {
    sql: `INSERT OR REPLACE INTO sync_ops (id, entity_type, entity_id, op, payload, created_at, retry_count, status, last_error)
          VALUES (?,?,?,?,?,?,?,?,?)`,
    params: [op.id, op.entityType, op.entityId, op.op, op.payload, op.createdAt, op.retryCount, op.status, op.lastError],
  };
}

/** After a failed push: one more attempt counted, and the error kept for diagnostics. */
export function failureStatement(op: SyncOp, error: string): QueueStatement {
  return {
    sql: 'UPDATE sync_ops SET retry_count = retry_count + 1, last_error = ?, status = ? WHERE id = ?',
    params: [error, op.retryCount + 1 >= 10 ? 'failed' : 'pending', op.id],
  };
}

/** After the server accepted an operation. */
export function sentStatement(id: string): QueueStatement {
  return { sql: "UPDATE sync_ops SET status = 'sent', last_error = NULL WHERE id = ?", params: [id] };
}

export type QueuedChange = { table: string; id: string; op?: SyncOpKind; payload?: unknown };

/**
 * Wraps a repository write so the same change is queued for sync after it lands
 * locally (Stage 6 §4: save locally, then add to the queue).
 *
 * Queueing is deliberately best-effort: if the queue write itself fails, the
 * user's record is already saved and the app must not report a failure for it.
 */
export type EnqueueFn = (op: SyncOp) => Promise<void>;

async function defaultEnqueue(op: SyncOp): Promise<void> {
  const { enqueue } = await import('../db/sync-ops');
  await enqueue(op);
}

export function withQueue<A extends unknown[]>(
  write: (...args: A) => Promise<unknown>,
  describe: (...args: A) => QueuedChange | null,
  enqueue: EnqueueFn = defaultEnqueue,
): (...args: A) => Promise<unknown> {
  return async (...args: A) => {
    const result = await write(...args);
    const change = describe(...args);
    if (!change) return result;
    try {
      await enqueue({
        id: `op_${change.table}_${change.id}_${Date.now().toString(36)}`,
        entityType: change.table,
        entityId: change.id,
        op: change.op ?? 'upsert',
        payload: change.payload === undefined ? null : JSON.stringify(change.payload),
        createdAt: new Date().toISOString(),
        retryCount: 0,
        status: 'pending',
        lastError: null,
      });
    } catch {
      /* the record is saved; the queue catches up on the next change */
    }
    return result;
  };
}
