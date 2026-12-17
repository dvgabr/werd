import test from 'node:test';
import assert from 'node:assert/strict';

import { hadithOfEdition, pickByDay, tafsirAyahOf } from '../src/lib/home-content';
import type { HadithEdition } from '../src/lib/hadith-parse';

const book: HadithEdition = {
  id: 'book-riyad',
  name: 'رياض الصالحين',
  sections: ['باب الإخلاص', 'باب الصبر'],
  hadiths: [
    { number: 1, text: 'أ', section: 'باب الإخلاص' },
    { number: 2, text: 'ب', section: 'باب الإخلاص' },
    { number: 3, text: 'ج', section: 'باب الصبر' },
  ],
};

const nawawi: HadithEdition = { ...book, id: 'book-nawawi40', name: 'الأربعون النووية' };

test('the pick belongs to the day and repeats only when the list does', () => {
  const list = ['a', 'b', 'c'];
  assert.equal(pickByDay(list, 0), 'a');
  assert.equal(pickByDay(list, 2), 'c');
  assert.equal(pickByDay(list, 3), 'a');
  assert.equal(pickByDay(list, -1), 'c', 'a negative day still lands on the list');
  assert.equal(pickByDay([], 4), null);
});

test('the daily hadith walks the book in order and names its book', () => {
  const first = hadithOfEdition(book, 0, 'رياض الصالحين');
  assert.equal(first?.number, 1);
  assert.equal(first?.source, 'رياض الصالحين 1');
  assert.equal(first?.chapterIndex, 0);
  assert.equal(first?.rowIndex, 0);
  assert.equal(first?.href, '/hadith/book/book-riyad');

  const third = hadithOfEdition(book, 2, 'رياض الصالحين');
  assert.equal(third?.number, 3);
  assert.equal(third?.chapterIndex, 1, 'the third hadith is in the second chapter');
  assert.equal(third?.rowIndex, 0);
  assert.equal(hadithOfEdition(book, 3, 'رياض الصالحين')?.number, 1, 'it wraps to the start');
});

test('the Nawawi book keeps the ids the app already stored', () => {
  assert.equal(hadithOfEdition(nawawi, 0, 'الأربعون النووية')?.id, 'nawawi-1');
  assert.equal(hadithOfEdition(book, 0, 'رياض الصالحين')?.id, 'book-riyad:1');
});

test('an empty book yields no hadith instead of an invented one', () => {
  const empty: HadithEdition = { id: 'x', name: 'x', sections: [], hadiths: [] };
  assert.equal(hadithOfEdition(empty, 0, 'x'), null);
});

test('the daily tafsir ayah stays inside the surah it picks', () => {
  const surahs = [
    { n: 1, ayahs: [1, 2, 3, 4, 5, 6, 7] },
    { n: 2, ayahs: [1, 2, 3] },
  ];
  assert.deepEqual(tafsirAyahOf(0, surahs), { surah: 1, ayah: 1 });
  assert.deepEqual(tafsirAyahOf(1, surahs), { surah: 2, ayah: 2 });
  assert.deepEqual(tafsirAyahOf(8, surahs), { surah: 1, ayah: 2 });
  assert.equal(tafsirAyahOf(0, []), null);
});
