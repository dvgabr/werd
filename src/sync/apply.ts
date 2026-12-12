/**
 * Applying what came back from the cloud (Stage 6 Phase D).
 *
 * The decision for each row is made by `resolveConflict`; this module only turns
 * those decisions into a plan, so the worker never writes to SQLite on a guess
 * and the plan can be tested without a database.
 */
import { resolveConflict, type LocalState } from './conflicts';
import type { RemoteChange } from './types';

export type ApplyPlan = {
  /** Rows to write locally (an upsert, or a tombstone when the remote delete wins). */
  write: { change: RemoteChange; deleted: boolean }[];
  /** Rows where a person has to choose; nothing is written for these. */
  conflicts: { change: RemoteChange; local: LocalState }[];
  /** Changes already identical locally, so nothing happens. */
  unchanged: number;
};

export function keyOf(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export function planApply(args: {
  local: Map<string, LocalState>;
  changes: RemoteChange[];
  graceMs?: number;
}): ApplyPlan {
  const plan: ApplyPlan = { write: [], conflicts: [], unchanged: 0 };
  for (const change of args.changes) {
    if (!change.entityId) continue;
    const local = args.local.get(keyOf(change.entityType, change.entityId)) ?? null;
    const decision = resolveConflict(
      change.entityType,
      local,
      { rev: change.rev, updatedAt: change.updatedAt, deletedAt: change.op === 'delete' ? change.updatedAt : null },
      args.graceMs,
    );
    if (decision === 'take-remote') {
      plan.write.push({ change, deleted: change.op === 'delete' });
    } else if (decision === 'needs-user' && local) {
      plan.conflicts.push({ change, local });
    } else {
      plan.unchanged += 1;
    }
  }
  return plan;
}
