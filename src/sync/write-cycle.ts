import { decideBetween, mergeFirstRecord } from './cas';
import type { CloudStore, RemoteChange, SyncOp } from './types';

export type WriteResult =
  | { kind: 'accepted'; version: string; written?: RemoteChange }
  | { kind: 'remote' | 'conflict'; current: RemoteChange }
  | { kind: 'rejected'; reason: string };

export async function pushWithVersion(store: Pick<CloudStore, 'push'>, op: SyncOp): Promise<WriteResult> {
  const attempt = async (candidate: SyncOp): Promise<WriteResult> => {
    const result = await store.push([candidate]);
    const version = result.versions?.[candidate.id];
    if (result.accepted.includes(candidate.id) && version) return { kind: 'accepted', version, written: result.written?.[candidate.id] };
    const rejected = result.rejected.find((r) => r.id === candidate.id);
    return rejected?.current ? { kind: 'conflict', current: rejected.current }
      : { kind: 'rejected', reason: rejected?.reason ?? 'missing-write-result' };
  };
  const initial = await attempt(op);
  if (initial.kind !== 'conflict') return initial;
  const decision = decideBetween(op, initial.current);
  if (decision === 'needs-user' || !initial.current.serverVersion) return initial;
  const merged = mergeFirstRecord(op, initial.current, decision === 'take-remote' ? 'remote' : 'local');
  if (decision === 'take-remote' && !merged) return { kind: 'remote', current: initial.current };
  // Even when policy favors local, a second racing writer goes to the UI.
  return attempt(merged ?? { ...op, baseVersion: initial.current.serverVersion });
}
