import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { SQL_HADITH_READS_RANGE, SQL_REVIEWS_RANGE, SQL_SESSIONS_RANGE, SQL_TAFSIR_READS_RANGE } from '../src/db/queries';
import { defaultActivities, missingDefaults } from '../src/db/default-activities';
import { DEFAULT_SETTINGS } from '../src/store/defaults';

/**
 * Repository-level tests. They run the app's real migration statements and the
 * real range queries against an in-memory SQLite database, so a schema change or
 * a broken WHERE clause fails here instead of on a device.
 */

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) {
    for (const sql of migration.statements) db.exec(sql);
  }
  return db;
}

const TODAY = '2026-12-11';

test('every migration applies cleanly from an empty database', () => {
  const db = freshDb();
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((r) => String((r as { name: string }).name));
  for (const table of ['activities', 'bookmarks', 'daily_records', 'hadith_reads', 'memorization', 'memorization_reviews', 'reading_sessions', 'settings', 'tafsir_reads', 'bookmark_collections']) {
    assert.ok(tables.includes(table), `${table} exists after migrating`);
  }
  const version = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  assert.equal(version?.user_version ?? 0, 0, 'user_version is set by the app, not by the statements');
});

test('the schema keeps bookmarks, memorization and reading sessions columns', () => {
  const db = freshDb();
  const cols = (table: string) =>
    db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((r) => String((r as { name: string }).name));
  assert.ok(cols('bookmarks').includes('collection_id'));
  for (const c of ['notes', 'difficulty', 'duration_minutes', 'type']) assert.ok(cols('memorization').includes(c), `memorization.${c}`);
  for (const c of ['content_type', 'content_ref', 'start_ref', 'end_ref', 'duration_seconds', 'achieved_value', 'status']) {
    assert.ok(cols('reading_sessions').includes(c), `reading_sessions.${c}`);
  }
});

test('day-range queries include records made earlier today', () => {
  const db = freshDb();
  db.prepare('INSERT INTO hadith_reads (id, hadith_id, read_at, notes) VALUES (?,?,?,?)').run('h1', 'hadith-1', `${TODAY}T14:30:00.000Z`, null);
  db.prepare('INSERT INTO tafsir_reads (id, tafsir_id, read_at, duration_seconds, notes) VALUES (?,?,?,?,?)').run('t1', 'tafsir-1', `${TODAY}T09:05:00.000Z`, 60, null);
  db.prepare('INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, created_at) VALUES (?,?,?,?,?,?)').run('m1', 2, 1, 5, 'new', `${TODAY}T07:00:00.000Z`);
  db.prepare('INSERT INTO memorization_reviews (id, memorization_id, scheduled_at, completed_at, quality, notes) VALUES (?,?,?,?,?,?)').run(
    'r1',
    'm1',
    `${TODAY}T08:00:00.000Z`,
    null,
    null,
    null,
  );
  db.prepare(
    'INSERT INTO reading_sessions (id, content_type, content_ref, start_ref, end_ref, started_at, completed_at, duration_seconds, target_value, achieved_value, status, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
  ).run('s1', 'quran', '1', '1', '7', `${TODAY}T10:00:00.000Z`, `${TODAY}T10:20:00.000Z`, 1200, 1, 1, 'completed', null);

  assert.equal(db.prepare(SQL_HADITH_READS_RANGE).all(TODAY, TODAY).length, 1);
  assert.equal(db.prepare(SQL_TAFSIR_READS_RANGE).all(TODAY, TODAY).length, 1);
  assert.equal(db.prepare(SQL_REVIEWS_RANGE).all(TODAY, TODAY).length, 1);
  assert.equal(db.prepare(SQL_SESSIONS_RANGE).all('quran', TODAY, TODAY).length, 1);

  // A range that ends the day before must not see today's rows.
  assert.equal(db.prepare(SQL_HADITH_READS_RANGE).all('2026-12-01', '2026-12-10').length, 0);
  assert.equal(db.prepare(SQL_TAFSIR_READS_RANGE).all('2026-12-01', '2026-12-10').length, 0);
  assert.equal(db.prepare(SQL_SESSIONS_RANGE).all('quran', '2026-12-01', '2026-12-10').length, 0);
});

test('a range spanning several days returns every row inside it, newest first', () => {
  const db = freshDb();
  const insert = db.prepare('INSERT INTO hadith_reads (id, hadith_id, read_at, notes) VALUES (?,?,?,?)');
  insert.run('a', 'h', '2026-12-09T07:00:00.000Z', null);
  insert.run('b', 'h', '2026-12-11T07:00:00.000Z', null);
  insert.run('c', 'h', '2026-12-11T20:00:00.000Z', null);
  insert.run('d', 'h', '2026-12-01T07:00:00.000Z', null);
  const rows = db.prepare(SQL_HADITH_READS_RANGE).all('2026-12-09', TODAY) as { id: string }[];
  assert.deepEqual(rows.map((r) => r.id), ['c', 'b', 'a']);
});

test('migration 6 adds the habit, routine and calendar tables', () => {
  const db = freshDb();
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((r) => String((r as { name: string }).name));
  for (const t of ['habit_categories', 'habit_schedule_history', 'routines', 'routine_steps', 'routine_records', 'islamic_events']) {
    assert.ok(tables.includes(t), `${t} exists`);
  }
  const activityCols = db
    .prepare('PRAGMA table_info(activities)')
    .all()
    .map((r) => String((r as { name: string }).name));
  for (const c of ['category_id', 'color', 'verification', 'schedule_config', 'checklist', 'start_date', 'end_date', 'paused', 'target_period', 'updated_at']) {
    assert.ok(activityCols.includes(c), `activities.${c}`);
  }
  const fastingCols = db
    .prepare('PRAGMA table_info(fasting_records)')
    .all()
    .map((r) => String((r as { name: string }).name));
  for (const c of ['status', 'started_at', 'ended_at']) assert.ok(fastingCols.includes(c), `fasting_records.${c}`);
});

test('a schedule change closes the previous entry and keeps old days readable', () => {
  const db = freshDb();
  const insert = (id: string, from: string) =>
    db
      .prepare(
        'INSERT INTO habit_schedule_history (id, activity_id, schedule_config, target_value, target_period, effective_from, effective_until) VALUES (?,?,?,?,?,?,?)',
      )
      .run(id, 'a1', JSON.stringify({ kind: 'daily' }), 1, 'day', from, null);
  insert('s1', '2026-12-01');
  // The app closes the open entry the day before a new one starts.
  db.prepare('UPDATE habit_schedule_history SET effective_until = ? WHERE activity_id = ? AND effective_until IS NULL AND effective_from < ?').run(
    '2026-12-10',
    'a1',
    '2026-12-10',
  );
  insert('s2', '2026-12-10');
  const rows = db.prepare('SELECT id, effective_from, effective_until FROM habit_schedule_history WHERE activity_id = ? ORDER BY effective_from').all('a1') as {
    id: string;
    effective_from: string;
    effective_until: string | null;
  }[];
  assert.deepEqual(rows.map((r) => [r.id, r.effective_from, r.effective_until]), [
    ['s1', '2026-12-01', '2026-12-10'],
    ['s2', '2026-12-10', null],
  ]);
});

test('routine steps keep their order and unique activities, and records are one per day', () => {
  const db = freshDb();
  db.prepare('INSERT INTO routines (id, name_ar, name_en, enabled, sort_order, created_at) VALUES (?,?,?,?,?,?)').run('r1', 'روتين', 'Routine', 1, 0, '2026-12-01T00:00:00.000Z');
  const step = db.prepare('INSERT INTO routine_steps (id, routine_id, activity_id, sort_order) VALUES (?,?,?,?)');
  step.run('st1', 'r1', 'a1', 0);
  step.run('st2', 'r1', 'a2', 1);
  assert.throws(() => step.run('st3', 'r1', 'a1', 2), /UNIQUE|constraint/i, 'the same activity cannot be added twice to one routine');
  const steps = db.prepare('SELECT activity_id FROM routine_steps WHERE routine_id = ? ORDER BY sort_order').all('r1') as { activity_id: string }[];
  assert.deepEqual(steps.map((x) => x.activity_id), ['a1', 'a2']);

  const rec = db.prepare(
    'INSERT INTO routine_records (id, routine_id, date, status, notes, completed_at) VALUES (?,?,?,?,?,?) ON CONFLICT(routine_id, date) DO UPDATE SET status = excluded.status',
  );
  rec.run('rr1', 'r1', '2026-12-11', 'partial', null, null);
  rec.run('rr2', 'r1', '2026-12-11', 'completed', null, '2026-12-11T20:00:00.000Z');
  const rows = db.prepare('SELECT status FROM routine_records WHERE routine_id = ? AND date = ?').all('r1', '2026-12-11') as { status: string }[];
  assert.equal(rows.length, 1, 'one routine record per day');
  assert.equal(rows[0].status, 'completed');
});

test('a cancelled fast is stored as cancelled, not as a missed day', () => {
  const db = freshDb();
  db.prepare(
    'INSERT INTO fasting_records (id, date, type, planned, completed, notes, status, started_at, ended_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET status = excluded.status',
  ).run('f1', '2026-12-11', 'monday', 1, 0, null, 'cancelled', null, null);
  const row = db.prepare('SELECT status, planned FROM fasting_records WHERE date = ?').get('2026-12-11') as { status: string; planned: number };
  assert.equal(row.status, 'cancelled');
  assert.equal(row.planned, 1, 'it was planned and then cancelled, which is not the same as never planned');
});

test('archiving keeps the activity row and its history instead of deleting it', () => {
  const db = freshDb();
  db.prepare(
    'INSERT INTO activities (id, key, title_ar, title_en, category, target, tracking, enabled, archived, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  ).run('act1', 'k', 'ذكر', 'Dhikr', 'dhikr', 3, 'value', 1, 0, 1, `${TODAY}T00:00:00.000Z`);
  db.prepare('INSERT INTO daily_records (id, activity_id, date, value, target, completed, completed_at, notes) VALUES (?,?,?,?,?,?,?,?)').run(
    'rec1',
    'act1',
    TODAY,
    2,
    3,
    0,
    null,
    null,
  );
  db.prepare('UPDATE activities SET archived = 1 WHERE id = ?').run('act1');
  const row = db.prepare('SELECT archived FROM activities WHERE id = ?').get('act1') as { archived: number };
  assert.equal(row.archived, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM daily_records WHERE activity_id = ?').get('act1')?.n, 1, 'history survives archiving');
});

test('an install seeded before witr, duha, the night prayer and dhikr receives them on upgrade', () => {
  // The five rawatib rows are what migration 7 inserted into older databases.
  const existing = ['rawatib_fajr', 'rawatib_dhuhr_before', 'rawatib_dhuhr_after', 'rawatib_maghrib_after', 'rawatib_isha_after'].map(
    (key) => ({ id: `act_${key}`, key }),
  );
  const missing = missingDefaults(DEFAULT_SETTINGS, existing).map((a) => a.key);
  for (const key of ['witr', 'duha', 'qiyam', 'dhikr', 'quran_wird']) {
    assert.ok(missing.includes(key), `${key} is added to an old install`);
  }
  assert.ok(!missing.includes('rawatib_fajr'), 'a row that already exists is never inserted twice');
});

test('a full install and an archived default both stay untouched', () => {
  assert.equal(missingDefaults(DEFAULT_SETTINGS, defaultActivities(DEFAULT_SETTINGS)).length, 0);
  // Archived rows are still rows: an activity the user hid must not come back.
  const archived = defaultActivities(DEFAULT_SETTINGS).map((a) => ({ ...a, archived: a.key === 'duha' }));
  assert.equal(missingDefaults(DEFAULT_SETTINGS, archived).length, 0);
  // A row with the same key but a different id (a renamed legacy row) is still the same activity.
  const legacy = [{ id: 'legacy_duha', key: 'duha' }];
  assert.ok(!missingDefaults(DEFAULT_SETTINGS, legacy).some((a) => a.key === 'duha'));
});
