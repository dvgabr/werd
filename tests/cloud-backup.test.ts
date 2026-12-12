import test from 'node:test';
import assert from 'node:assert/strict';

import { backupObjectPath, isBackupDue } from '../src/lib/backup-schedule';
import { createBackupStore } from '../src/cloud/backup-store';
import { CloudError } from '../src/sync/types';

/**
 * Cloud backup (Stage 6 Phase C): when it is due, where the file goes, and what
 * the storage calls look like. The provider is driven by a stub server; no real
 * bucket exists yet, so this proves the logic and the request shape only.
 */

const NOW = Date.parse('2026-12-12T10:00:00Z');

test('K1: an automatic backup is due on schedule, and never more than once an hour', () => {
  assert.equal(isBackupDue({ frequency: 'off', lastAt: null, now: NOW }), false);
  assert.equal(isBackupDue({ frequency: 'daily', lastAt: null, now: NOW }), true, 'never backed up counts as due');
  assert.equal(isBackupDue({ frequency: 'daily', lastAt: new Date(NOW - 3600000).toISOString(), now: NOW }), false, 'an hour is not a day');
  assert.equal(isBackupDue({ frequency: 'daily', lastAt: new Date(NOW - 25 * 3600000).toISOString(), now: NOW }), true);
  assert.equal(isBackupDue({ frequency: 'weekly', lastAt: new Date(NOW - 6 * 86400000).toISOString(), now: NOW }), false);
  assert.equal(isBackupDue({ frequency: 'weekly', lastAt: new Date(NOW - 8 * 86400000).toISOString(), now: NOW }), true);
  // a broken timestamp must not block backups forever
  assert.equal(isBackupDue({ frequency: 'daily', lastAt: 'not-a-date', now: NOW }), true);
});

test('K2: one object per account per day, under the user id', () => {
  const path = backupObjectPath('user-1', new Date('2026-12-12T10:00:00Z'));
  assert.equal(path, 'user-1/ward-backup-2026-12-12.json');
  assert.ok(path.startsWith('user-1/'), 'the path starts with the owner id, which the storage policy relies on');
});

function stub(handler: (url: string, init: RequestInit) => { status: number; body?: string }) {
  const calls: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body as string | undefined,
    });
    const result = handler(String(input), init ?? {});
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      text: async () => result.body ?? '',
      json: async () => JSON.parse(result.body ?? 'null'),
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

test('K3: an upload goes to the user folder in the private bucket, as an overwrite', async () => {
  const { fetchImpl, calls } = stub(() => ({ status: 200 }));
  const store = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl }, 'token-1');
  const result = await store.upload('user-1/ward-backup-2026-12-12.json', '{"app":"ward"}');
  assert.equal(result.bytes, '{"app":"ward"}'.length);
  assert.equal(calls[0].url, 'https://x.supabase.co/storage/v1/object/ward-backups/user-1/ward-backup-2026-12-12.json');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].headers['x-upsert'], 'true', 'a repeat backup replaces the file instead of failing');
  assert.equal(calls[0].headers.Authorization, 'Bearer token-1');
  assert.equal(calls[0].body, '{"app":"ward"}');
});

test('K4: a missing backup is a null, not an error, and a forbidden one is a clear refusal', async () => {
  const missing = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: stub(() => ({ status: 404 })).fetchImpl }, 't');
  assert.equal(await missing.download('user-1/none.json'), null);

  const denied = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: stub(() => ({ status: 403 })).fetchImpl }, 't');
  await assert.rejects(() => denied.download('other-user/x.json'), (e: unknown) => e instanceof CloudError && e.code === 'NO_SESSION');
});

test('K5: the downloaded file is the same text that was uploaded', async () => {
  const body = '{"app":"ward","version":2}';
  const store = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: stub(() => ({ status: 200, body })).fetchImpl }, 't');
  assert.equal(await store.download('user-1/ward-backup-2026-12-12.json'), body);
});

test('K6: a dead network during backup is reported, and deleting a missing file is fine', async () => {
  const offline = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  const store = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: offline }, 't');
  await assert.rejects(() => store.upload('user-1/x.json', '{}'), (e: unknown) => e instanceof CloudError && e.code === 'NETWORK');

  const removing = createBackupStore({ url: 'https://x.supabase.co', anonKey: 'anon', fetchImpl: stub(() => ({ status: 404 })).fetchImpl }, 't');
  await removing.remove('user-1/gone.json');
});
