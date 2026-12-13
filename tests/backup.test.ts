import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { NOT_BACKED_UP, USER_TABLES, resetStatements } from '../src/db/tables';
import {
  BackupError,
  buildBackup,
  checksumOf,
  incompleteTables,
  parseBackup,
  restoreStatements,
  summarizeBackup,
  type BackupTables,
} from '../src/db/backup-format';

/**
 * Backup, restore and "erase everything" (Stage 6 Phase A).
 *
 * These run the app's real migrations, the real backup format and the real SQL
 * statements against an in-memory SQLite database, so a table that is added to
 * the schema and forgotten by the backup fails here.
 */

function migrate(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const migration of MIGRATIONS) {
    for (const sql of migration.statements) db.exec(sql);
  }
  return db;
}

function tablesOf(db: DatabaseSync): string[] {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => String((r as { name: string }).name));
}

type Col = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number };

function columnsOf(db: DatabaseSync, table: string): Col[] {
  return db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Col[];
}

function allowedColumnsOf(db: DatabaseSync): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const table of USER_TABLES) out[table] = columnsOf(db, table).map((c) => c.name);
  return out;
}

/** One row per table, carrying a value for every column the schema requires. */
function sampleRow(db: DatabaseSync, table: string): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const c of columnsOf(db, table)) {
    const numeric = /INT|REAL|NUM/i.test(c.type);
    if (!(c.pk || (c.notnull && c.dflt_value === null))) continue;
    if (numeric) row[c.name] = 1;
    else row[c.name] = c.pk || c.name.endsWith('_id') ? 'x1' : `x-${table}`;
  }
  return row;
}

function seedEveryTable(db: DatabaseSync): void {
  for (const table of USER_TABLES) {
    const row = sampleRow(db, table);
    const cols = Object.keys(row);
    db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(
      ...(cols.map((c) => row[c]) as never[]),
    );
  }
}

function rowsOf(db: DatabaseSync, table: string): string[] {
  return db
    .prepare(`SELECT * FROM ${table}`)
    .all()
    .map((r) => JSON.stringify(r, Object.keys(r as object).sort()))
    .sort();
}

test('B1: the backup covers every table the migrations create', () => {
  const db = migrate();
  const inSchema = tablesOf(db).filter((t) => !t.startsWith('sqlite_'));
  const covered = new Set<string>([...USER_TABLES, ...NOT_BACKED_UP]);
  const missing = inSchema.filter((t) => !covered.has(t));
  assert.deepEqual(missing, [], `tables the backup would skip: ${missing.join(', ')}`);
  assert.equal(covered.size, inSchema.length);
  // machinery tables are deliberately outside the backup
  for (const table of NOT_BACKED_UP) assert.ok(!USER_TABLES.includes(table as never));
});

test('B2: a backup round trip restores every row of every table', () => {
  const source = migrate();
  seedEveryTable(source);

  const tables: BackupTables = {};
  for (const table of USER_TABLES) {
    tables[table] = source.prepare(`SELECT * FROM ${table}`).all() as unknown as Record<string, unknown>[];
  }
  const file = buildBackup({ tables, schemaVersion: 7, createdAt: '2026-12-12T00:00:00.000Z' });

  const target = migrate();
  // Something already on the target, to prove the restore replaces it.
  target.prepare("INSERT INTO daily_records (id, activity_id, date, value, target, completed) VALUES ('old','a','2020-01-01',1,1,1)").run();

  const statements = restoreStatements(file, allowedColumnsOf(target));
  target.exec('BEGIN; INSERT INTO sync_capture_guard VALUES (1);');
  for (const s of statements) target.prepare(s.sql).run(...(s.params as never[]));
  target.exec('DELETE FROM sync_capture_guard; COMMIT;');

  for (const table of USER_TABLES) {
    assert.deepEqual(rowsOf(target, table), rowsOf(source, table), `${table} survived the round trip`);
  }
});

test('B3: a restore empties tables the file has no rows for', () => {
  const tables: BackupTables = {};
  for (const table of USER_TABLES) tables[table] = [];
  const file = buildBackup({ tables, schemaVersion: 7 });

  const target = migrate();
  seedEveryTable(target);
  for (const s of restoreStatements(file, allowedColumnsOf(target))) target.prepare(s.sql).run(...(s.params as never[]));
  for (const table of USER_TABLES) {
    const n = target.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
    assert.equal(n.n, 0, `${table} is empty after restoring an empty backup`);
  }
});

test('B4: a column name outside the schema is refused instead of reaching the SQL', () => {
  const db = migrate();
  const allowed = allowedColumnsOf(db);
  const crafted = {
    app: 'ward',
    version: 2,
    schemaVersion: 7,
    createdAt: '2026-12-12T00:00:00.000Z',
    tables: { daily_records: [{ 'id) VALUES (1); DROP TABLE daily_records; --': 1 }] },
  };
  assert.throws(
    () => parseBackup(JSON.stringify(crafted), { allowedColumns: allowed, currentSchemaVersion: 7 }),
    (e: unknown) => e instanceof BackupError && e.code === 'UNKNOWN_COLUMN',
  );
  // and the table is still there
  assert.ok(tablesOf(db).includes('daily_records'));
});

test('B5: a damaged file is rejected before anything is written', () => {
  const db = migrate();
  const allowed = allowedColumnsOf(db);
  const file = buildBackup({ tables: { settings: [{ key: 'lang', value: '"ar"' }] }, schemaVersion: 7 });
  const tampered = { ...file, tables: { settings: [{ key: 'lang', value: '"en"' }] } };
  assert.throws(
    () => parseBackup(JSON.stringify(tampered), { allowedColumns: allowed, currentSchemaVersion: 7 }),
    (e: unknown) => e instanceof BackupError && e.code === 'CHECKSUM_MISMATCH',
  );
});

test('B6: declared counts must match the rows that are actually there', () => {
  const db = migrate();
  const allowed = allowedColumnsOf(db);
  const file = buildBackup({ tables: { settings: [{ key: 'lang', value: '"ar"' }] }, schemaVersion: 7 });
  const lying = { ...file, counts: { ...file.counts, settings: 5 }, checksum: checksumOf(file.tables) };
  assert.throws(
    () => parseBackup(JSON.stringify(lying), { allowedColumns: allowed, currentSchemaVersion: 7 }),
    (e: unknown) => e instanceof BackupError && e.code === 'COUNT_MISMATCH',
  );
});

test('B7: a file from a newer schema is refused, not half-applied', () => {
  const db = migrate();
  const allowed = allowedColumnsOf(db);
  const file = buildBackup({ tables: {}, schemaVersion: 99 });
  assert.throws(
    () => parseBackup(JSON.stringify(file), { allowedColumns: allowed, currentSchemaVersion: 7 }),
    (e: unknown) => e instanceof BackupError && e.code === 'NEWER_SCHEMA',
  );
});

test('B8: an old file reports the tables it never carried', () => {
  const db = migrate();
  const allowed = allowedColumnsOf(db);
  // The format shipped before Stage 6: eleven tables, no counts, no checksum.
  const legacy = {
    app: 'ward',
    version: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    tables: {
      settings: [],
      activities: [],
      activity_snapshots: [],
      daily_records: [],
      prayer_records: [],
      quran_records: [],
      dhikr_sessions: [],
      fasting_records: [],
      reminders: [],
      bookmarks: [],
      memorization: [],
    },
  };
  const parsed = parseBackup(JSON.stringify(legacy), { allowedColumns: allowed, currentSchemaVersion: 7 });
  const missing = incompleteTables(parsed);
  assert.ok(missing.includes('reading_sessions'));
  assert.ok(missing.includes('memorization_reviews'));
  assert.ok(missing.includes('hadith_reads'));
  assert.equal(missing.length, USER_TABLES.length - 11);
  assert.equal(summarizeBackup(parsed).missingTables.length, missing.length);
});

test('B9: erase statements cover every table, including one added by a later migration', () => {
  const db = migrate();
  const present = [...tablesOf(db), 'future_table'];
  const statements = resetStatements(present);
  const deleted = statements.map((s) => s.replace('DELETE FROM ', ''));
  assert.ok(deleted.includes('future_table'), 'a table added later is erased too');
  assert.equal(new Set(deleted).size, present.length);
  // children before parents, so foreign keys stay satisfied
  assert.ok(deleted.indexOf('memorization_reviews') < deleted.indexOf('memorization'));
  assert.ok(deleted.indexOf('routine_steps') < deleted.indexOf('routines'));
});

test('B10: erase really empties a database that has rows everywhere', () => {
  const db = migrate();
  seedEveryTable(db);
  for (const sql of resetStatements(tablesOf(db))) db.exec(sql);
  for (const table of tablesOf(db)) {
    const n = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
    assert.equal(n.n, 0, `${table} is empty`);
  }
});
