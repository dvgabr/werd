import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';

/**
 * Query plans for the reads that run on every screen (Stage 6 §8).
 *
 * This does not measure milliseconds; it checks that SQLite can use an index
 * instead of walking a whole history. A plan that says SCAN on a table that grows
 * with every day of use is the thing to catch before a release.
 */

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) for (const sql of migration.statements) d.exec(sql);
  return d;
}

function plan(d: DatabaseSync, sql: string, ...params: unknown[]): string {
  const rows = d.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...(params as never[])) as unknown as { detail: string }[];
  return rows.map((r) => r.detail).join(' | ');
}

test('P1: day and range reads on activity records use an index', () => {
  const d = db();
  const byDate = plan(d, 'SELECT * FROM daily_records WHERE date = ?', '2026-12-12');
  assert.match(byDate, /USING (COVERING )?INDEX/);
  const range = plan(d, 'SELECT * FROM daily_records WHERE date >= ? AND date <= ? ORDER BY date ASC', '2026-12-01', '2026-12-31');
  assert.match(range, /USING (COVERING )?INDEX/);
});

test('P2: prayer, quran and dhikr range reads use an index', () => {
  const d = db();
  for (const table of ['prayer_records', 'quran_records']) {
    const p = plan(d, `SELECT * FROM ${table} WHERE date >= ? AND date <= ?`, '2026-12-01', '2026-12-31');
    assert.match(p, /USING (COVERING )?INDEX/, `${table} range`);
  }
  const dhikr = plan(d, 'SELECT * FROM dhikr_sessions WHERE dhikr_id = ? AND date = ?', 'm1', '2026-12-12');
  assert.match(dhikr, /USING (COVERING )?INDEX/);
});

test('P3: reading sessions and reviews are read by their own indexes', () => {
  const d = db();
  const sessions = plan(
    d,
    'SELECT * FROM reading_sessions WHERE content_type = ? AND started_at >= ? || \'T00:00:00\' AND started_at <= ? || \'T23:59:59.999Z\' ORDER BY started_at DESC',
    'quran',
    '2026-12-01',
    '2026-12-31',
  );
  assert.match(sessions, /USING (COVERING )?INDEX/);
  const reviews = plan(d, 'SELECT * FROM memorization_reviews WHERE memorization_id = ?', 'm1');
  assert.match(reviews, /USING (COVERING )?INDEX/);
});

test('P4: the sync queue is read by status, not by walking the table', () => {
  const d = db();
  const pending = plan(d, "SELECT * FROM sync_ops WHERE status = 'pending' ORDER BY created_at ASC LIMIT 500");
  assert.match(pending, /USING (COVERING )?INDEX/);
});

test('P5: timestamp range reads use the timestamp index, not a table scan', () => {
  const d = db();
  for (const table of ['hadith_reads', 'tafsir_reads']) {
    const p = plan(
      d,
      `SELECT * FROM ${table} WHERE read_at >= ? || 'T00:00:00' AND read_at <= ? || 'T23:59:59.999Z' ORDER BY read_at DESC`,
      '2026-12-01',
      '2026-12-31',
    );
    assert.match(p, /USING (COVERING )?INDEX/, `${table} range uses an index`);
  }
  const reviews = plan(
    d,
    "SELECT * FROM memorization_reviews WHERE scheduled_at >= ? || 'T00:00:00' AND scheduled_at <= ? || 'T23:59:59.999Z' ORDER BY scheduled_at ASC",
    '2026-12-01',
    '2026-12-31',
  );
  assert.match(reviews, /USING (COVERING )?INDEX/);
});
