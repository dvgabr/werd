import { resolveConflict, type LocalState } from './conflicts';
import { naturalTables, type NaturalTable } from '../db/natural-keys';
import type { RemoteChange, SyncOp } from './types';

export function stateFromRow(row: Record<string, unknown>): LocalState {
  return { rev: Number(row.rev ?? 0), updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
    deletedAt: typeof row.deleted_at === 'string' ? row.deleted_at : null };
}

export function decideBetween(op: SyncOp, remote: RemoteChange) {
  const local = stateFromRow(JSON.parse(op.payload ?? '{}'));
  const cloud = stateFromRow(JSON.parse(remote.payload ?? '{}'));
  if (local.deletedAt && !cloud.deletedAt) {
    return Date.parse(cloud.updatedAt ?? '') > Date.parse(local.deletedAt) ? 'needs-user' : 'keep-local';
  }
  if (local.rev === cloud.rev && Date.parse(local.updatedAt ?? '') === Date.parse(cloud.updatedAt ?? '') && op.op === remote.op) {
    const a = JSON.parse(op.payload ?? '{}') as Record<string, unknown>;
    const b = JSON.parse(remote.payload ?? '{}') as Record<string, unknown>;
    return Object.keys(a).every((key) => key === 'updated_at' || (key === 'deleted_at' && a[key] && b[key]
      ? Date.parse(String(a[key])) === Date.parse(String(b[key])) : a[key] === b[key])) ? 'take-remote' : 'needs-user';
  }
  return resolveConflict(op.entityType, local, { ...cloud, updatedAt: remote.updatedAt });
}

/** Two independently created daily rows may have complementary optional fields.
 * Preserve those fields. If both set a field differently, keep policy's winner. */
export function mergeFirstRecord(op: SyncOp, remote: RemoteChange, winner: 'local' | 'remote'): SyncOp | null {
  if ((op.baseVersion ?? '0') !== '0' || op.op !== 'upsert' || remote.op !== 'upsert' ||
      !naturalTables.includes(op.entityType as NaturalTable)) return null;
  const local = JSON.parse(op.payload ?? '{}') as Record<string, unknown>;
  const cloud = JSON.parse(remote.payload ?? '{}') as Record<string, unknown>;
  const primary = winner === 'local' ? local : cloud;
  const other = winner === 'local' ? cloud : local;
  const merged = { ...primary };
  const optional = ['notes', 'actual', 'scheduled', 'congregation', 'completed_at', 'started_at', 'ended_at'];
  for (const key of optional) if (merged[key] == null && other[key] != null) merged[key] = other[key];
  if (winner === 'remote' && optional.every((key) => merged[key] === cloud[key])) return null;
  return { ...op, payload: JSON.stringify(merged), baseVersion: remote.serverVersion };
}
