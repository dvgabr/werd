import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveConflict, entityClass } from '../src/sync/conflicts';
import { migrationOps, verifyCounts } from '../src/sync/migrate';
import { sessionIsFresh, type StoredSession } from '../src/auth/session-model';
import { createSupabaseProvider } from '../src/cloud/supabase';
import { resolveCloudConfig } from '../src/cloud/config';
import { CloudError, type SyncOp } from '../src/sync/types';

/**
 * Phase B: conflict policy, guest migration, session handling, and the Supabase
 * provider against a stub server.
 *
 * The provider tests prove the request shapes (URL, headers, body) and the error
 * mapping. They do NOT prove that a real Supabase project accepts them: there is
 * no project and no key, and the SQL in supabase/ has never been executed.
 */

const T = (iso: string) => iso;

test('C1: history is never destroyed by an older device', () => {
  // an append-only row edited on two devices: the higher revision wins, a tie keeps the local one
  assert.equal(resolveConflict('prayer_records', { rev: 1, updatedAt: T('2026-12-12T08:00:00Z'), deletedAt: null }, { rev: 2, updatedAt: T('2026-12-12T09:00:00Z'), deletedAt: null }), 'take-remote');
  assert.equal(resolveConflict('prayer_records', { rev: 3, updatedAt: T('2026-12-12T09:00:00Z'), deletedAt: null }, { rev: 2, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'keep-local');
  assert.equal(entityClass('quran_records'), 'append-only');
});

test('C2: a delete on one device wins, unless this device edited the row after the delete', () => {
  const remoteDelete = { rev: 5, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: T('2026-12-12T10:00:00Z') };
  assert.equal(resolveConflict('daily_records', { rev: 2, updatedAt: T('2026-12-12T09:00:00Z'), deletedAt: null }, remoteDelete), 'take-remote');
  assert.equal(resolveConflict('daily_records', { rev: 4, updatedAt: T('2026-12-15T09:00:00Z'), deletedAt: null }, remoteDelete), 'needs-user');
});

test('C3: preferences take the newer timestamp, habits surface a real tie instead of guessing', () => {
  assert.equal(resolveConflict('settings', { rev: 1, updatedAt: T('2026-12-12T09:00:00Z'), deletedAt: null }, { rev: 1, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'take-remote');
  assert.equal(resolveConflict('settings', { rev: 9, updatedAt: T('2026-12-12T11:00:00Z'), deletedAt: null }, { rev: 1, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'keep-local');
  assert.equal(resolveConflict('activities', { rev: 2, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }, { rev: 2, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'keep-local');
  assert.equal(resolveConflict('activities', { rev: 2, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }, { rev: 3, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'needs-user');
  assert.equal(entityClass('activities'), 'definition');
});

test('C4: a row this device never had is simply taken', () => {
  assert.equal(resolveConflict('daily_records', null, { rev: 1, updatedAt: T('2026-12-12T10:00:00Z'), deletedAt: null }), 'take-remote');
});

test('C5: the guest migration produces one upsert per row, keyed by the row id, and repeats safely', () => {
  const ops = migrationOps({
    now: '2026-12-12T10:00:00.000Z',
    tables: {
      daily_records: [{ id: 'r1', activity_id: 'a1', date: '2026-12-01' }, { id: 'r2', activity_id: 'a1', date: '2026-12-02' }],
      settings: [{ key: 'lang', value: '"ar"' }],
      activities: [],
    },
  });
  assert.equal(ops.length, 3);
  assert.ok(ops.every((op) => op.op === 'upsert' && op.status === 'pending'));
  assert.equal(new Set(ops.map((op) => op.id)).size, ops.length, 'operation ids are unique');
  const again = migrationOps({ now: '2026-12-12T10:00:00.000Z', tables: { daily_records: [{ id: 'r1', activity_id: 'a1', date: '2026-12-01' }] } });
  assert.equal(again[0].id, 'mig:daily_records:r1', 'the same row always produces the same operation id');
});

test('C6: a migration is only complete when every table arrived whole', () => {
  assert.deepEqual(verifyCounts({ daily_records: 2, prayer_records: 1 }, { daily_records: 2, prayer_records: 1 }), { ok: true, missing: [] });
  const short = verifyCounts({ daily_records: 2, prayer_records: 1 }, { daily_records: 1, prayer_records: 1 });
  assert.equal(short.ok, false);
  assert.deepEqual(short.missing, [{ table: 'daily_records', expected: 2, actual: 1 }]);
  // a table that never arrived at all counts as missing
  assert.equal(verifyCounts({ quran_records: 3 }, {}).ok, false);
});

test('C7: a session expires a minute early, and no expiry means it does not expire', () => {
  const now = Date.parse('2026-12-12T10:00:00Z');
  const base: StoredSession = { accessToken: 'a', refreshToken: 'r', expiresAt: now + 120000, userId: 'u', email: null };
  assert.equal(sessionIsFresh(base, now), true);
  assert.equal(sessionIsFresh({ ...base, expiresAt: now + 30000 }, now), false);
  assert.equal(sessionIsFresh({ ...base, expiresAt: null }, now), true);
});

test('C8: with no keys the app resolves to the "none" provider', () => {
  assert.equal(resolveCloudConfig({}, {}), null);
  assert.equal(resolveCloudConfig({ EXPO_PUBLIC_SUPABASE_URL: 'http://insecure.example', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' }, {}), null);
  assert.deepEqual(resolveCloudConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' }, {}), {
    url: 'https://x.supabase.co',
    anonKey: 'k',
  });
});

/* --------------------------- provider against a stub --------------------------- */

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function stubFetch(handler: (call: Call) => { status: number; body?: unknown }): { fetchImpl: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    };
    calls.push(call);
    const result = handler(call);
    const text = result.body === undefined ? '' : JSON.stringify(result.body);
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      text: async () => text,
      json: async () => JSON.parse(text),
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const TOKEN = { access_token: 'at', refresh_token: 'rt', expires_at: 2000000000, user: { id: 'user-1', email: 'a@b.c' } };

test('P1: signing in posts to the token endpoint with the anon key and no bearer', async () => {
  const { fetchImpl, calls } = stubFetch((call) => (call.url.includes('/auth/v1/token') ? { status: 200, body: TOKEN } : { status: 404 }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  const session = await provider.auth.signIn('a@b.c', 'pw');
  assert.equal(session.userId, 'user-1');
  assert.equal(calls[0].url, 'https://x.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(calls[0].headers.apikey, 'anon');
  assert.equal(calls[0].headers.Authorization, undefined, 'sign-in carries no bearer token');
  assert.deepEqual(calls[0].body, { email: 'a@b.c', password: 'pw' });
});

test('P2: a wrong password is a clear refusal, not a generic failure', async () => {
  const { fetchImpl } = stubFetch(() => ({ status: 400, body: { error: 'invalid_grant' } }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await assert.rejects(() => provider.auth.signIn('a@b.c', 'wrong'), (e: unknown) => e instanceof CloudError && e.code === 'INVALID_CREDENTIALS');
});

test('P3: pushing sends an upsert scoped to the user, and never touches a table that is not the user\'s', async () => {
  const { fetchImpl, calls } = stubFetch((call) => (call.url.includes('/auth/v1/token') ? { status: 200, body: TOKEN } : { status: 201 }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await provider.auth.signIn('a@b.c', 'pw');
  const ops: SyncOp[] = [
    { id: 'o1', entityType: 'daily_records', entityId: 'r1', op: 'upsert', payload: JSON.stringify({ id: 'r1', date: '2026-12-01', value: 1 }), createdAt: 'x', retryCount: 0, status: 'pending', lastError: null },
    { id: 'o2', entityType: 'sync_ops', entityId: 'r1', op: 'upsert', payload: '{}', createdAt: 'x', retryCount: 0, status: 'pending', lastError: null },
  ];
  const result = await provider.store.push(ops);
  assert.deepEqual(result.accepted, ['o1']);
  assert.equal(result.rejected[0].id, 'o2');
  const post = calls.find((c) => c.url.includes('/rest/v1/daily_records'));
  assert.ok(post);
  assert.match(post!.url, /on_conflict=user_id,id/);
  assert.equal(post!.headers.Authorization, 'Bearer at');
  assert.equal(post!.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.deepEqual((post!.body as Record<string, unknown>[])[0].user_id, 'user-1');
});

test('P4: a dead network is reported as a network failure, not as a crash', async () => {
  const fetchImpl = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await assert.rejects(() => provider.auth.signIn('a@b.c', 'pw'), (e: unknown) => e instanceof CloudError && e.code === 'NETWORK');
});

test('P5: any call without a session refuses before it reaches the network', async () => {
  const { fetchImpl, calls } = stubFetch(() => ({ status: 200, body: [] }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await assert.rejects(() => provider.store.pull(null), (e: unknown) => e instanceof CloudError && e.code === 'NO_SESSION');
  assert.equal(calls.length, 0, 'nothing was sent');
});

test('P6: a password reset resolves the same whether or not the account exists', async () => {
  const { fetchImpl } = stubFetch(() => ({ status: 400, body: { error: 'user not found' } }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await provider.auth.requestPasswordReset('nobody@example.com');
  const ok = stubFetch(() => ({ status: 200, body: {} }));
  const second = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: ok.fetchImpl });
  await second.auth.requestPasswordReset('somebody@example.com');
});

test('P7: deleting the account removes the user\'s rows and signs this device out', async () => {
  const { fetchImpl, calls } = stubFetch((call) => (call.url.includes('/auth/v1/token') ? { status: 200, body: TOKEN } : { status: 204 }));
  const provider = createSupabaseProvider({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl });
  await provider.auth.signIn('a@b.c', 'pw');
  await provider.auth.deleteAccount();
  const deletes = calls.filter((c) => c.method === 'DELETE');
  assert.ok(deletes.length > 0, 'rows were deleted');
  assert.ok(deletes.every((c) => c.url.includes('user_id=eq.user-1')), 'only this user\'s rows');
  assert.equal(await provider.auth.currentSession(), null, 'signed out afterwards');
});
