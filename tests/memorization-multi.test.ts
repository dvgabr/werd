import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MIGRATIONS } from '../src/db/schema';
import { buildMemorizationEntries, memorizedAyahs } from '../src/lib/memorization';

/**
 * The add-memorization screen must offer every surah and save one record per
 * picked surah. These tests pin both halves of that.
 */

const QURAN = JSON.parse(readFileSync(join(import.meta.dirname, '../src/data/quran.json'), 'utf8')) as {
  surahs: { n: number; name: string; ayahs: unknown[] }[];
};

function db(): DatabaseSync {
  const database = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) for (const sql of migration.statements) database.exec(sql);
  return database;
}

test('M1: the Quran data behind the picker holds all 114 surahs', () => {
  assert.equal(QURAN.surahs.length, 114);
  assert.equal(QURAN.surahs[0].n, 1);
  assert.equal(QURAN.surahs[113].n, 114);
  assert.ok(QURAN.surahs.every((s, i) => s.n === i + 1), 'every surah number is present in order');
  assert.ok(QURAN.surahs.every((s) => s.ayahs.length > 0), 'no surah has an empty Ayah list');
  assert.equal(QURAN.surahs[11].n, 12, 'Yusuf is the twelfth surah, not the only one');
});

test('M2: three picked surahs become three separate records with their own ranges', () => {
  const entries = buildMemorizationEntries({
    picked: [
      { surah: 2, from: 1, to: 5 },
      { surah: 12, from: 3, to: 9 },
      { surah: 114, from: 1, to: 6 },
    ],
    surahLength: (n) => QURAN.surahs[n - 1]?.ayahs.length ?? 1,
    kind: 'new',
    today: '2026-12-11',
  });
  assert.equal(entries.length, 3, 'one record per surah, never merged');
  assert.deepEqual(
    entries.map((e) => [e.surah, e.ayahStart, e.ayahEnd]),
    [
      [2, 1, 5],
      [12, 3, 9],
      [114, 1, 6],
    ],
  );
  assert.ok(entries.every((e) => e.nextReview === '2026-12-11'));
});

test('M3: a range past the end of a surah is clamped, and a duplicate surah is not saved twice', () => {
  const anNas = QURAN.surahs[113];
  const entries = buildMemorizationEntries({
    picked: [
      { surah: 114, from: 1, to: 99 },
      { surah: 114, from: 2, to: 3 },
    ],
    surahLength: (n) => QURAN.surahs[n - 1]?.ayahs.length ?? 1,
    kind: 'new',
    today: '2026-12-11',
  });
  assert.equal(entries.length, 1, 'the same surah picked twice is one record');
  assert.equal(entries[0].ayahEnd, anNas.ayahs.length, 'clamped to the surah length');
});

test('M4: the saved rows land in the database as separate memorization records', () => {
  const database = db();
  const insert = database.prepare(
    'INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, quality, last_review, next_review, created_at, notes, difficulty, duration_minutes, type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const entries = buildMemorizationEntries({
    picked: [
      { surah: 2, from: 1, to: 5 },
      { surah: 12, from: 3, to: 9 },
    ],
    surahLength: (n) => QURAN.surahs[n - 1]?.ayahs.length ?? 1,
    kind: 'new',
    today: '2026-12-11',
  });
  for (const [index, entry] of entries.entries()) {
    insert.run(`m${index}`, entry.surah, entry.ayahStart, entry.ayahEnd, entry.kind, null, null, entry.nextReview, '2026-12-11T10:00:00.000Z', null, null, 0, entry.type);
  }
  const rows = database.prepare('SELECT surah, ayah_start, ayah_end FROM memorization ORDER BY surah').all() as {
    surah: number;
    ayah_start: number;
    ayah_end: number;
  }[];
  assert.equal(rows.length, 2, 'two rows, not one merged row');
  assert.deepEqual(rows.map((r) => r.surah), [2, 12]);
  const ranges = rows.map((r) => ({ surah: r.surah, ayahStart: r.ayah_start, ayahEnd: r.ayah_end, kind: 'new' as const, quality: null, lastReview: null, nextReview: null, createdAt: '', notes: null, difficulty: null, durationMinutes: 0, type: 'new' as const }));
  const memorized = memorizedAyahs(ranges);
  assert.equal(memorized.get(2)?.size, 5);
  assert.equal(memorized.get(12)?.size, 7);
});
