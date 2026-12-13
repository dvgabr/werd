import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from '../src/db/schema';
import { USER_TABLES } from '../src/db/tables';
import { naturalId } from '../src/db/natural-keys';
import { entityPredicate, remoteWrite } from '../src/db/sync-sql';
import { resumeCapture, restoreSyncCleanup, suspendCapture } from '../src/db/sync-write';
import { pushWithVersion } from '../src/sync/write-cycle';
import { migrationOps } from '../src/sync/migrate';
import { syncColumns } from '../src/sync/entities';
import type { CloudStore, RemoteChange, SyncOp } from '../src/sync/types';

const old = '2026-12-12T08:00:00.000Z';
const recent = '2026-12-12T09:00:00.000Z';
function applyMigrations(db: DatabaseSync, from = 0, through = 10) {
  for (const migration of MIGRATIONS.filter((m) => m.version > from && m.version <= through)) {
    for (const sql of migration.statements) db.exec(sql);
  }
}
function db() {
  const d = new DatabaseSync(':memory:');
  d.exec('PRAGMA foreign_keys=ON');
  return d;
}
function cloud(entityType: string, entityId: string, data: Record<string, unknown>, version = '2'): RemoteChange {
  return { entityType, entityId, op: data.deleted_at ? 'delete' : 'upsert', payload: JSON.stringify(data),
    updatedAt: String(data.updated_at ?? old), rev: Number(data.rev ?? 1), serverVersion: version };
}
function op(entityType: string, entityId: string, data: Record<string, unknown>, baseVersion = '0'): SyncOp {
  return { id: 'op', entityType, entityId, op: 'upsert', payload: JSON.stringify(data), baseVersion,
    createdAt: recent, status: 'pending', retryCount: 0, lastError: null };
}

test('B1: updating memorization from cloud preserves its existing review under SQLite foreign keys', () => {
  const d = db();
  applyMigrations(d);
  d.exec("INSERT INTO memorization (id,surah,ayah_start,ayah_end,created_at) VALUES ('m',1,1,2,'now'); INSERT INTO memorization_reviews (id,memorization_id,scheduled_at) VALUES ('r','m','later');");
  const change = cloud('memorization','m',{ id: 'm', surah: 1, ayah_start: 2, ayah_end: 2, created_at: 'now', rev: 7 });
  d.exec(suspendCapture);
  const replacement = remoteWrite('memorization', change);
  d.prepare(replacement.sql).run(...replacement.params as never[]);
  d.exec(resumeCapture);
  assert.equal(d.prepare("SELECT ayah_start FROM memorization WHERE id='m'").get()?.ayah_start, 2);
  assert.equal(d.prepare("SELECT memorization_id FROM memorization_reviews WHERE id='r'").get()?.memorization_id, 'm');
});

test('B3: settings and snapshots are queried and updated by their real keys, with trusted columns only', () => {
  const d = db();
  applyMigrations(d);
  d.exec(suspendCapture);
  for (const [table, id, data] of [
    ['settings', 'theme', { key: 'wrong', value: 'dark', injected_column: 4 }],
    ['activity_snapshots','["2026-12-12","a"]',{ category: 'fard', title_ar: 'عنوان', title_en: 'Title', target: 2 }],
  ] as const) {
    const statement = remoteWrite(table, cloud(table, id, data));
    d.prepare(statement.sql).run(...statement.params as never[]);
    const filter = entityPredicate(table, id);
    assert.ok(d.prepare(`SELECT * FROM ${table} WHERE ${filter.sql}`).get(...filter.params));
  }
  d.exec(resumeCapture);
  assert.deepEqual(migrationOps({ tables: { activity_snapshots: [{ date: '2026-12-12', activity_id: 'a' }] }, now: recent }).map((item) => item.entityId), ['["2026-12-12","a"]']);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM sync_ops').get()?.n, 0);
});

test('B4: real migrated SQLite writes stamp revisions and queue canonical SQL payloads atomically', () => {
  const d = db();
  applyMigrations(d);
  for (const table of USER_TABLES) {
    const available = new Set(d.prepare(`PRAGMA table_info(${table})`).all().map((col) => col.name));
    assert.ok(syncColumns(table).every((column) => available.has(column)), table);
  }
  d.exec(`INSERT INTO daily_records(id,activity_id,date) VALUES ('d','a','2026-12-12');
    INSERT INTO prayer_records(id,prayer,date) VALUES ('p','fajr','2026-12-12');
    INSERT INTO quran_records(id,date,surah,ayah_start,ayah_end) VALUES ('q','2026-12-12',1,1,2);
    UPDATE daily_records SET value=8 WHERE id='d';
    UPDATE prayer_records SET status='ontime' WHERE id='p';
    INSERT INTO settings(key,value) VALUES ('theme','"dark"'),('syncLastAt','local');`);
  const rows = d.prepare('SELECT entity_type,payload FROM sync_ops ORDER BY rowid').all();
  assert.equal(rows.length, 6);
  const latest = Object.fromEntries(rows.map((row) => [String(row.entity_type), JSON.parse(String(row.payload))]));
  assert.equal(latest.daily_records.activity_id, 'a');
  assert.equal(latest.daily_records.value, 8);
  assert.equal(latest.daily_records.rev, 2);
  assert.match(latest.daily_records.updated_at, /^\d{4}-\d\d-\d\dT/);
  assert.equal(latest.prayer_records.rev, 2);
  assert.equal(latest.quran_records.ayah_start, 1);
  assert.equal(latest.settings.key, 'theme');
  d.exec("BEGIN; UPDATE prayer_records SET status='late'; ROLLBACK;");
  assert.equal(d.prepare('SELECT COUNT(*) n FROM sync_ops').get()?.n, 6);
});

test('Should-fix: deleting a reading session, reviewing, and changing routines/habits all queue changes', () => {
  const d = db();
  applyMigrations(d);
  d.exec(`INSERT INTO reading_sessions(id,content_type,content_ref,start_ref,end_ref,started_at) VALUES('s','quran','1','1','1','now');
    DELETE FROM reading_sessions WHERE id='s';
    INSERT INTO memorization(id,surah,ayah_start,ayah_end,created_at) VALUES('m',1,1,2,'now');
    INSERT INTO memorization_reviews(id,memorization_id,scheduled_at) VALUES('r','m','soon');
    UPDATE memorization_reviews SET quality=4 WHERE id='r';
    INSERT INTO routines(id,name_ar,name_en,created_at) VALUES('r','عنوان','Name','now');
    INSERT INTO habit_categories(id,name_ar,name_en,created_at) VALUES('c','عنوان','Name','now');`);
  const rows = d.prepare('SELECT entity_type,op,payload FROM sync_ops ORDER BY rowid').all();
  assert.equal(rows.find((row) => row.entity_type === 'reading_sessions' && row.op === 'delete')?.op, 'delete');
  assert.ok(JSON.parse(String(rows[1].payload)).deleted_at);
  assert.equal(rows.filter((row) => row.entity_type === 'memorization_reviews').length, 2);
  assert.ok(rows.some((row) => row.entity_type === 'routines'));
  assert.ok(rows.some((row) => row.entity_type === 'habit_categories'));
});

test('CAS: stale revision gets the current row and retries with its version exactly once', async () => {
  const local = op('settings','theme',{ key: 'theme', value: 'local', updated_at: recent, rev: 3 }, '1');
  const current = cloud('settings','theme',{ key: 'theme', value: 'remote', updated_at: old, rev: 2 });
  for (const secondRace of [false, true]) {
    const attempts: string[] = [];
    const push: CloudStore['push'] = async ([candidate]) => {
      attempts.push(candidate.baseVersion!);
      if (candidate.baseVersion === '1' || secondRace) return { accepted: [], rejected: [{ id: candidate.id, reason: 'version-conflict', current }] };
      return { accepted: [candidate.id], rejected: [], versions: { [candidate.id]: '3' } };
    };
    assert.equal((await pushWithVersion({ push }, local)).kind, secondRace ? 'conflict' : 'accepted');
    assert.deepEqual(attempts, ['1', '2']);
  }
});

test('Natural IDs: two upgraded offline prayer records converge into one row with complementary fields preserved', async () => {
  const devices = [db(),db()];
  for (const [i, d] of devices.entries()) {
    applyMigrations(d, 0, 9);
    d.prepare('INSERT INTO prayer_records(id,prayer,date,status,actual,notes,updated_at,rev) VALUES(?,?,?,?,?,?,?,1)')
      .run(`legacy-${i}`, 'fajr', '2026-12-12', 'ontime', i === 0 ? '05:12' : null, i === 1 ? 'note' : null, i === 0 ? old : recent);
    d.prepare("INSERT INTO sync_ops(id,entity_type,entity_id,op,created_at) VALUES('legacy-op','prayer_records',?,'upsert',?)").run(`legacy-${i}`, old);
    applyMigrations(d, 9);
  }
  const ids = devices.map((d) => d.prepare('SELECT id FROM prayer_records').get()?.id);
  const expected = naturalId('prayer_records','fajr','2026-12-12');
  assert.deepEqual(ids, [expected, expected]);
  assert.equal(devices[0].prepare("SELECT entity_id FROM sync_ops WHERE id='legacy-op'").get()?.entity_id, expected);
  const first = devices[0].prepare('SELECT * FROM prayer_records').get()!;
  const second = devices[1].prepare('SELECT * FROM prayer_records').get()!;
  const result = await pushWithVersion({ push: async ([candidate]) => {
    if (candidate.baseVersion === '0') return { accepted: [], rejected: [{ id: candidate.id, reason: 'version-conflict', current: cloud('prayer_records', expected, first) }] };
    const change = cloud('prayer_records', expected, JSON.parse(candidate.payload!), '3');
    return { accepted: [candidate.id], rejected: [], versions: { [candidate.id]: '3' }, written: { [candidate.id]: change } };
  } }, op('prayer_records',expected,second));
  assert.equal(result.kind, 'accepted');
  if (result.kind !== 'accepted' || !result.written) throw new Error('Missing merge');
  const statement = remoteWrite('prayer_records', result.written);
  for (const d of devices) {
    d.exec(suspendCapture);
    d.prepare(statement.sql).run(...statement.params as never[]);
    d.exec(resumeCapture);
    assert.deepEqual({ ...d.prepare('SELECT count(*) n,actual,notes FROM prayer_records').get() }, { n: 1, actual: '05:12', notes: 'note' });
  }
});


test('Restore clears stale queue, conflicts and cursors atomically without generating new events', () => {
  const d = db();
  applyMigrations(d);
  d.exec(`INSERT INTO settings VALUES('theme','"dark"',NULL,NULL,0);
    INSERT INTO sync_pull_state VALUES('owner','{}');
    INSERT INTO sync_row_version VALUES('settings','theme','1');
    INSERT INTO sync_conflicts(id,entity_type,entity_id,created_at) VALUES('c','settings','theme','now');`);
  const restore = () => {
    d.exec(suspendCapture);
    d.exec(`DELETE FROM settings; INSERT INTO settings(key,value) VALUES('theme','"light"');`);
    for (const sql of restoreSyncCleanup) d.exec(sql);
    d.exec(resumeCapture);
  };
  d.exec('BEGIN'); restore(); d.exec('ROLLBACK');
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM sync_ops').get()?.n, 1);
  assert.equal(d.prepare('SELECT value FROM settings').get()?.value, '"dark"');
  d.exec('BEGIN'); restore(); d.exec('COMMIT');
  assert.equal(d.prepare('SELECT value FROM settings').get()?.value, '"light"');
  for (const table of ['sync_ops','sync_conflicts','sync_row_version','sync_pull_state']) {
    assert.equal(d.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n, 0);
  }
});
