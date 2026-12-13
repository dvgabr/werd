import {
  CloudError,
  type CloudAuth,
  type CloudProvider,
  type CloudStatus,
  type PullResult,
  type PushResult,
  type RemoteChange,
  type Session,
  type SyncOp,
} from '../sync/types';
import { USER_TABLES, type UserTable } from '../db/tables';
import { entityIdOf, entityKeyValues, isDeviceSetting, isUserTable, pickSyncRow, syncColumns, syncKeys } from '../sync/entities';
import type { PullCursors } from '../sync/types';

/**
 * The Supabase implementation (Stage 6 Phase B).
 *
 * It talks to the public REST endpoints with the anon key, so nothing privileged
 * ships in the app: every request is authorised by the user's own token and
 * limited by the row-level policies in `supabase/policies.sql`. `service_role`
 * never appears here, by design.
 *
 * There is no Supabase project and no key yet, so this code has only been run
 * against a stub server in the tests. It is built and unit-tested, not "working".
 */

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  /** Injected so the tests can drive it without a network. */
  fetchImpl?: typeof fetch;
};

type Token = { access: string; refresh: string; expiresAt: number | null; userId: string; email: string | null };

function toSession(t: Token | null): Session | null {
  return t
    ? {
        userId: t.userId,
        email: t.email,
        expiresAt: t.expiresAt ? new Date(t.expiresAt).toISOString() : null,
        tokens: { access: t.access, refresh: t.refresh },
      }
    : null;
}

export function createSupabaseProvider(cfg: SupabaseConfig): CloudProvider {
  const base = cfg.url.replace(/\/+$/, '');
  const doFetch = cfg.fetchImpl ?? fetch;
  let token: Token | null = null;
  let authGeneration = 0;

  async function call(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<Response> {
    const headers: Record<string, string> = {
      apikey: cfg.anonKey,
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.auth !== false) {
      if (!token) throw new CloudError('NO_SESSION');
      headers.Authorization = `Bearer ${token.access}`;
    }
    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, { ...init, headers });
    } catch (e) {
      throw new CloudError('NETWORK', e instanceof Error ? e.message : String(e));
    }
    if (response.status === 401 || (response.status === 403 && path.startsWith('/auth/'))) throw new CloudError('NO_SESSION');
    return response;
  }

  async function body<T>(response: Response): Promise<T> {
    const text = await response.text();
    if (!response.ok) throw new CloudError('REJECTED', `${response.status}: ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  type TokenResponse = { access_token: string; refresh_token: string; expires_at?: number; user: { id: string; email?: string } };

  function adopt(payload: TokenResponse): Session {
    authGeneration += 1;
    token = {
      access: payload.access_token,
      refresh: payload.refresh_token,
      expiresAt: payload.expires_at ? payload.expires_at * 1000 : null,
      userId: payload.user.id,
      email: payload.user.email ?? null,
    };
    return toSession(token)!;
  }

  function remoteChange(table: UserTable, row: Record<string, unknown>): RemoteChange {
    const id = entityIdOf(table, row);
    const version = String(row.version ?? '');
    if (!id || !/^\d+$/.test(version) || typeof row.updated_at !== 'string') {
      throw new CloudError('REJECTED', `Invalid sync row: ${table}`);
    }
    return { entityType: table, entityId: id, op: row.deleted_at ? 'delete' : 'upsert',
      payload: JSON.stringify(pickSyncRow(table, row)), updatedAt: row.updated_at, rev: Number(row.rev ?? 0), serverVersion: version };
  }

  async function deleteAllRows(): Promise<void> {
    if (!token) throw new CloudError('NO_SESSION');
    for (const table of USER_TABLES) {
      const res = await call(`/rest/v1/${table}?user_id=eq.${encodeURIComponent(token.userId)}`, { method: 'DELETE' });
      if (!res.ok) throw new CloudError('REJECTED', `Cloud erase: ${table} (${res.status})`);
    }
  }

  const auth: CloudAuth = {
    async signUp(email, password) {
      const res = await call('/auth/v1/signup', { method: 'POST', auth: false, body: JSON.stringify({ email, password }) });
      const data = await body<TokenResponse | { user: { id: string; email?: string } }>(res);
      if (!('access_token' in data)) throw new CloudError('REJECTED', 'confirm-email');
      return adopt(data);
    },
    async signIn(email, password) {
      const res = await call('/auth/v1/token?grant_type=password', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email, password }),
      });
      if (res.status === 400) throw new CloudError('INVALID_CREDENTIALS');
      return adopt(await body<TokenResponse>(res));
    },
    async signOut() {
      authGeneration += 1;
      try {
        await call('/auth/v1/logout', { method: 'POST' });
      } catch {
        // a sign-out that cannot reach the server still signs this device out
      }
      token = null;
    },
    async requestPasswordReset(email) {
      // Always resolves the same way: whether an account exists is not revealed.
      try {
        await call('/auth/v1/recover', { method: 'POST', auth: false, body: JSON.stringify({ email }) });
      } catch {
        /* ignored on purpose */
      }
    },
    async deleteAccount() {
      // Removes the user's rows (the policies scope the delete to the owner) and
      // signs this device out. The auth user record itself needs a server-side
      // function or the dashboard: it cannot be deleted with the anon key, and
      // shipping service_role would be worse.
      await deleteAllRows();
      authGeneration += 1;
      token = null;
    },
    async currentSession() {
      return toSession(token);
    },
    async restore(stored) {
      const generation = authGeneration;
      const refresh = async () => {
        const response = await call('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', auth: false, body: JSON.stringify({ refresh_token: stored.refresh }),
        });
        if (response.status === 400) throw new CloudError('NO_SESSION');
        const payload = await body<TokenResponse>(response);
        return generation === authGeneration ? adopt(payload) : null;
      };
      if (stored.expiresAt !== null && stored.expiresAt <= Date.now() + 60_000) return refresh();
      try {
        const response = await call('/auth/v1/user', {
          method: 'GET', auth: false, headers: { Authorization: `Bearer ${stored.access}` },
        });
        const user = await body<{ id: string; email?: string }>(response);
        if (generation !== authGeneration) return null;
        token = { access: stored.access, refresh: stored.refresh, expiresAt: stored.expiresAt, userId: user.id, email: user.email ?? null };
        return toSession(token);
      } catch (e) {
        if (e instanceof CloudError && e.code === 'NO_SESSION') return refresh();
        throw e;
      }
    },
  };

  const store = {
    async push(ops: SyncOp[]): Promise<PushResult> {
      if (!token?.userId) throw new CloudError('NO_SESSION');
      const accepted: string[] = [];
      const rejected: PushResult['rejected'] = [];
      const versions: Record<string, string> = {};
      const written: Record<string, RemoteChange> = {};
      for (const op of ops) {
        if (!isUserTable(op.entityType) || (op.entityType === 'settings' && isDeviceSetting(op.entityId))) {
          rejected.push({ id: op.id, reason: 'unknown-table-or-device-setting' });
          continue;
        }
        const table = op.entityType;
        const data = pickSyncRow(table, JSON.parse(op.payload ?? '{}'));
        entityKeyValues(table, op.entityId).forEach((value, i) => { data[syncKeys(table)[i]] = value; });
        const writtenAt = typeof data.updated_at === 'string' ? data.updated_at : op.createdAt;
        data.updated_at = writtenAt;
        data.deleted_at = op.op === 'delete' ? data.deleted_at ?? writtenAt : null;
        const res = await call('/rest/v1/rpc/werd_sync_write', {
          method: 'POST', body: JSON.stringify({ target: table, base_version: op.baseVersion ?? '0', data }),
        });
        if (!res.ok) {
          rejected.push({ id: op.id, reason: `rejected:${res.status}` });
          continue;
        }
        const result = await body<{ accepted: boolean; row: Record<string, unknown> | null }>(res);
        const current = result.row && remoteChange(table, result.row);
        if (result.accepted && current?.serverVersion) {
          accepted.push(op.id);
          versions[op.id] = current.serverVersion;
          written[op.id] = current;
        } else {
          rejected.push({ id: op.id, reason: 'version-conflict', current: current ?? undefined });
        }
      }
      return { accepted, rejected, versions, written };
    },

    async pull(since: PullCursors | null, limit = 500): Promise<PullResult> {
      if (!token?.userId) throw new CloudError('NO_SESSION');
      const changes: RemoteChange[] = [];
      const cursors = { ...since };
      const pageSize = Math.max(1, Math.min(limit, 500));
      let hasMore = false;
      for (const table of USER_TABLES) {
        const params = new URLSearchParams({
          select: [...syncColumns(table), 'version::text', 'change_order::text'].join(','),
          user_id: `eq.${token.userId}`, order: 'change_order.asc', limit: String(pageSize),
        });
        if (since?.[table]) params.set('change_order', `gt.${since[table]}`);
        const res = await call(`/rest/v1/${table}?${params.toString()}`);
        if (!res.ok) throw new CloudError('REJECTED', `Pull failed: ${table} (${res.status})`);
        const rows = await body<Record<string, unknown>[]>(res);
        if (!Array.isArray(rows)) throw new CloudError('REJECTED', `Invalid pull page: ${table}`);
        for (const row of rows) {
          const order = String(row.change_order ?? '');
          if (!/^\d+$/.test(order) || BigInt(order) <= BigInt(cursors[table] ?? '0')) {
            throw new CloudError('REJECTED', `Invalid pull cursor: ${table}`);
          }
          const change = remoteChange(table, row);
          if (!(table === 'settings' && isDeviceSetting(change.entityId))) changes.push(change);
          cursors[table] = order;
        }
        if (rows.length === pageSize) {
          // Drain the parent before pulling any child that can reference it.
          hasMore = true;
          break;
        }
      }
      return { changes, cursors, hasMore };
    },

    async deleteAll(): Promise<void> {
      await deleteAllRows();
    },
  };

  return {
    id: 'supabase',
    async status(): Promise<CloudStatus> {
      return token ? 'signed-in' : 'signed-out';
    },
    auth,
    store,
  };
}
