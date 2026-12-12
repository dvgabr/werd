import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { USER_TABLES } from '../src/db/tables';

/**
 * Migration 8, the local foundation for cloud sync (Stage 6 Phase B).
 *
 * It has to hold on a database that already has the user's history in it, which
 * is the case that matters: nobody is upgrading from an empty install.
 */

function apply(db: DatabaseSync, upTo: number): void {
  for (const migration of MIGRATIONS) {
    if (migration.version > upTo) break;
    for (const sql of migration.statements) db.exec(sql);
  }
}

function applyOnly(db: DatabaseSync, version: number): void {
  const migration = MIGRATIONS.find((m) => m.version === version);
  if (!migration) throw new Error(`no migration ${version}`);
  for (const sql of migration.statements) db.exec(sql);
}

function columns(db: DatabaseSync, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => c.name);
}

test('S1: migration 8 keeps every existing row and adds the sync columns', () => {
  const db = new DatabaseSync(':memory:');
  apply(db, 7);
  db.exec("INSERT INTO daily_records (id, activity_id, date, value, target, completed) VALUES ('r1','a1','2026-12-01',1,1,1)");
  db.exec("INSERT INTO prayer_records (id, prayer, date, status) VALUES ('p1','fajr','2026-12-01','ontime')");
  db.exec("INSERT INTO memorization (id, surah, ayah_start, ayah_end, created_at) VALUES ('m1',2,1,5,'2026-01-01T00:00:00.000Z')");

  applyOnly(db, 8);

  for (const table of ['daily_records', 'prayer_records', 'memorization']) {
    const n = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
    assert.equal(n.n, 1, `${table} kept its row`);
    const cols = columns(db, table);
    for (const col of ['updated_at', 'deleted_at', 'rev']) assert.ok(cols.includes(col), `${table}.${col} exists`);
  }
  const rev = db.prepare('SELECT rev, deleted_at FROM daily_records').get() as { rev: number; deleted_at: string | null };
  assert.equal(rev.rev, 0, 'a row that predates sync starts at revision 0');
  assert.equal(rev.deleted_at, null, 'and is not a tombstone');
});

test('S2: every user table can carry a tombstone and a revision', () => {
  const db = new DatabaseSync(':memory:');
  apply(db, 8);
  for (const table of USER_TABLES) {
    const cols = columns(db, table);
    if (table === 'settings') continue; // key/value store, synced per key, not per row entity
    assert.ok(cols.includes('deleted_at'), `${table} has deleted_at`);
    assert.ok(cols.includes('rev'), `${table} has rev`);
    assert.ok(cols.includes('updated_at'), `${table} has updated_at`);
  }
});

test('S3: the local outbox exists with the fields an operation needs', () => {
  const db = new DatabaseSync(':memory:');
  apply(db, 8);
  const cols = columns(db, 'sync_ops');
  for (const col of ['id', 'entity_type', 'entity_id', 'op', 'payload', 'created_at', 'retry_count', 'status', 'last_error']) {
    assert.ok(cols.includes(col), `sync_ops.${col}`);
  }
  db.exec("INSERT INTO sync_ops (id, entity_type, entity_id, op, created_at) VALUES ('op1','daily_records','r1','upsert','2026-12-12T00:00:00.000Z')");
  const row = db.prepare('SELECT status, retry_count FROM sync_ops').get() as { status: string; retry_count: number };
  assert.equal(row.status, 'pending');
  assert.equal(row.retry_count, 0);
  // the same entity can be queued twice; the worker collapses them, the schema does not lie about it
  db.exec("INSERT INTO sync_ops (id, entity_type, entity_id, op, created_at) VALUES ('op2','daily_records','r1','upsert','2026-12-12T00:00:01.000Z')");
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sync_ops').get() as { n: number }).n, 2);
});

test('S3b: the conflicts table keeps both sides of a disagreement', () => {
  const db = new DatabaseSync(':memory:');
  apply(db, 9);
  const cols = columns(db, 'sync_conflicts');
  for (const col of ['id', 'entity_type', 'entity_id', 'local_json', 'remote_json', 'created_at']) {
    assert.ok(cols.includes(col), `sync_conflicts.${col}`);
  }
});

test('S4: re-running migration 8 statements is tolerated, as the app does on a half-applied upgrade', () => {
  const db = new DatabaseSync(':memory:');
  apply(db, 8);
  const m8 = MIGRATIONS.find((m) => m.version === 8)!;
  let skipped = 0;
  for (const sql of m8.statements) {
    try {
      db.exec(sql);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      assert.match(message, /duplicate column name|already exists/i, `unexpected failure: ${message}`);
      skipped += 1;
    }
  }
  assert.ok(skipped > 0, 'the duplicate columns were the ones skipped');
  const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'sync_ops'").get() as { n: number };
  assert.equal(n.n, 1);
});

test('S5: the schema version only moves forward and no migration drops a table', () => {
  const versions = MIGRATIONS.map((m) => m.version);
  assert.deepEqual(versions, [...versions].sort((a, b) => a - b));
  assert.equal(new Set(versions).size, versions.length);
  for (const migration of MIGRATIONS) {
    for (const sql of migration.statements) {
      assert.ok(!/DROP\s+TABLE/i.test(sql), `migration ${migration.version} drops a table`);
      assert.ok(!/DELETE\s+FROM/i.test(sql), `migration ${migration.version} deletes rows`);
    }
  }
});
