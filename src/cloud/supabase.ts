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
import { USER_TABLES } from '../db/tables';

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
    if (response.status === 401 || response.status === 403) throw new CloudError('NO_SESSION');
    return response;
  }

  async function body<T>(response: Response): Promise<T> {
    const text = await response.text();
    if (!response.ok) throw new CloudError('REJECTED', `${response.status}: ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  type TokenResponse = { access_token: string; refresh_token: string; expires_at?: number; user: { id: string; email?: string } };

  function adopt(payload: TokenResponse): Session {
    token = {
      access: payload.access_token,
      refresh: payload.refresh_token,
      expiresAt: payload.expires_at ? payload.expires_at * 1000 : null,
      userId: payload.user.id,
      email: payload.user.email ?? null,
    };
    return toSession(token)!;
  }

  async function deleteAllRows(): Promise<void> {
    if (!token) throw new CloudError('NO_SESSION');
    for (const table of USER_TABLES) {
      await call(`/rest/v1/${table}?user_id=eq.${token.userId}`, { method: 'DELETE' });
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
      token = null;
    },
    async currentSession() {
      return toSession(token);
    },
    async restore(stored) {
      token = { access: stored.access, refresh: stored.refresh, expiresAt: stored.expiresAt, userId: '', email: null };
      const res = await call('/auth/v1/user', { method: 'GET' });
      if (!res.ok) {
        token = null;
        return null;
      }
      const user = (await res.json()) as { id: string; email?: string };
      token = { ...token, userId: user.id, email: user.email ?? null };
      return toSession(token);
    },
  };

  const store = {
    async push(ops: SyncOp[]): Promise<PushResult> {
      if (!token) throw new CloudError('NO_SESSION');
      const accepted: string[] = [];
      const rejected: { id: string; reason: string }[] = [];
      const byTable = new Map<string, SyncOp[]>();
      for (const op of ops) {
        if (!USER_TABLES.includes(op.entityType as never)) {
          rejected.push({ id: op.id, reason: 'unknown-table' });
          continue;
        }
        const list = byTable.get(op.entityType) ?? [];
        list.push(op);
        byTable.set(op.entityType, list);
      }
      for (const [table, list] of byTable) {
        const rows = list
          .filter((op) => op.op === 'upsert')
          .map((op) => ({ ...(op.payload ? JSON.parse(op.payload) : {}), user_id: token!.userId }));
        if (rows.length) {
          const res = await call(`/rest/v1/${table}?on_conflict=user_id,id`, {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(rows),
          });
          if (!res.ok) {
            const text = await res.text();
            for (const op of list) rejected.push({ id: op.id, reason: `rejected:${res.status}:${text.slice(0, 120)}` });
            continue;
          }
        }
        for (const op of list) {
          if (op.op === 'delete') {
            const res = await call(`/rest/v1/${table}?id=eq.${encodeURIComponent(op.entityId)}`, { method: 'DELETE' });
            if (!res.ok) {
              rejected.push({ id: op.id, reason: `rejected:${res.status}` });
              continue;
            }
          }
          accepted.push(op.id);
        }
      }
      return { accepted, rejected };
    },

    async pull(since: string | null, limit = 500): Promise<PullResult> {
      const changes: RemoteChange[] = [];
      let cursor = since;
      for (const table of USER_TABLES) {
        const params = new URLSearchParams({ select: '*', order: 'updated_at.asc', limit: String(limit) });
        if (since) params.set('updated_at', `gt.${since}`);
        const res = await call(`/rest/v1/${table}?${params.toString()}`);
        if (!res.ok) continue;
        const rows = (await res.json()) as Record<string, unknown>[];
        for (const row of rows) {
          changes.push({
            entityType: table,
            entityId: String(row.id ?? row.key ?? ''),
            op: row.deleted_at ? 'delete' : 'upsert',
            payload: JSON.stringify(row),
            updatedAt: String(row.updated_at ?? ''),
            rev: Number(row.rev ?? 0),
          });
          if (!cursor || String(row.updated_at ?? '') > cursor) cursor = String(row.updated_at ?? '');
        }
      }
      return { changes, cursor };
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
