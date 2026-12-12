import test from 'node:test';
import assert from 'node:assert/strict';

import { hadithProvider } from '../src/content';

/**
 * The hadith screen must carry the complete Forty Hadith of Imam al-Nawawi, in
 * their book order, instead of the old short selection.
 */
test('the bundled hadith are the complete Forty Hadith of Imam al-Nawawi', () => {
  const all = hadithProvider.all();
  assert.equal(all.length, 42, 'the nawawi40 book contains 42 reports');
  assert.deepEqual(
    all.map((h) => h.id),
    Array.from({ length: 42 }, (_, i) => `nawawi-${i + 1}`),
    'ids follow the book order',
  );
  assert.ok(all.every((h) => h.text.trim().length > 0), 'no report is empty');

  // The first and last reports are the ones the book opens and closes with.
  assert.match(all[0].text, /الْأَعْمَالُ بِالنِّيَّاتِ/);
  assert.match(all[41].text, /يَا ابْنَ آدَمَ/);

  const collections = hadithProvider.collections;
  assert.equal(collections.length, 1, 'the book is one collection, not a mixed selection');
  assert.equal(collections[0].nameAr, 'الأربعون النووية');
  assert.equal(collections[0].count, 42);
  assert.equal(hadithProvider.byCollection(collections[0].id).length, 42);
  assert.equal(hadithProvider.collectionId('nawawi-1'), collections[0].id);
  assert.equal(hadithProvider.collectionId('nawawi-42'), collections[0].id);
  assert.equal(hadithProvider.byId('nawawi-1')?.source, 'الأربعون النووية 1');
});
