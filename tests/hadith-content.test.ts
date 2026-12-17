import test from 'node:test';
import assert from 'node:assert/strict';

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { hadithProvider } from '../src/content';
import { seedNawawi } from './support/nawawi-fixture';

/**
 * The Forty Hadith are no longer shipped in the bundle: the text is the
 * downloaded nawawi40 edition, and the provider is the same ids and references
 * over it, so saved positions keep pointing at the same hadith.
 */
test('the hadith provider reads the downloaded Forty Hadith in book order', () => {
  assert.equal(hadithProvider.all().length, 0, 'nothing is invented before the download lands');

  seedNawawi();
  const all = hadithProvider.all();
  assert.equal(all.length, 42, 'the nawawi40 book contains 42 reports');
  assert.deepEqual(
    all.map((h) => h.id),
    Array.from({ length: 42 }, (_, i) => `nawawi-${i + 1}`),
    'ids follow the book order',
  );
  assert.ok(all.every((h) => h.text.trim().length > 0), 'no report is empty');

  const collections = hadithProvider.collections;
  assert.equal(collections.length, 1, 'the book is one collection, not a mixed selection');
  assert.equal(collections[0].nameAr, 'الأربعون النووية');
  assert.equal(collections[0].count, 42);
  assert.equal(hadithProvider.byCollection(collections[0].id).length, 42);
  assert.equal(hadithProvider.collectionId('nawawi-1'), collections[0].id);
  assert.equal(hadithProvider.collectionId('nawawi-42'), collections[0].id);
  assert.equal(hadithProvider.byId('nawawi-1')?.source, 'الأربعون النووية 1');
});

test('no hadith text ships in the bundle any more', () => {
  const content = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'data', 'content.json'), 'utf8'));
  assert.equal('hadith' in content, false, 'the bundled hadith array is gone');
  assert.equal(existsSync(join(import.meta.dirname, '..', 'src', 'data', 'tafsir-muyassar.json')), false);
});
