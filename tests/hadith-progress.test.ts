import test from 'node:test';
import assert from 'node:assert/strict';

import { chaptersOf, clampPosition, markRead, readingPercent } from '../src/lib/hadith-progress';
import type { HadithEdition } from '../src/lib/hadith-data';

const book: HadithEdition = {
  id: 'hadith-test',
  name: 'كتاب اختبار',
  sections: ['باب الوضوء', 'باب الصلاة'],
  hadiths: [
    { number: 1, text: 'أ', section: 'باب الوضوء' },
    { number: 2, text: 'ب', section: 'باب الوضوء' },
    { number: 3, text: 'ج', section: 'باب الصلاة' },
    { number: 4, text: 'د', section: 'باب الصلاة' },
  ],
};

test('a book splits into its chapters in the order it lists them', () => {
  const chapters = chaptersOf(book);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].name, 'باب الوضوء');
  assert.equal(chapters[0].rows.length, 2);
  assert.equal(chapters[1].rows[1].number, 4);
});

test('progress counts hadith opened, not the book being installed', () => {
  assert.equal(readingPercent(book, undefined), 0);
  assert.equal(readingPercent(book, { opened: [], section: 0, index: 0 }), 0);
  assert.equal(readingPercent(book, { opened: [1], section: 0, index: 0 }), 25);
  assert.equal(readingPercent(book, { opened: [1, 2, 3, 4], section: 1, index: 1 }), 100);
});

test('opening the same hadith twice does not inflate progress', () => {
  const once = markRead(undefined, 0, 0, 1);
  const twice = markRead(once, 0, 0, 1);
  assert.deepEqual(twice.opened, [1]);
  assert.equal(twice.section, 0);
  assert.equal(twice.index, 0);
  assert.equal(readingPercent(book, twice), 25);
});

test('the saved position moves with the reader and clamps to the book', () => {
  const at = markRead(undefined, 1, 1, 4);
  assert.equal(at.section, 1);
  assert.equal(at.index, 1);
  const clamped = clampPosition({ opened: [], section: 9, index: 9 }, chaptersOf(book));
  assert.deepEqual(clamped, { section: 1, index: 1 });
  const empty = clampPosition(undefined, []);
  assert.deepEqual(empty, { section: 0, index: 0 });
});

test('a book with chapter ids but no chapter names still splits into chapters', () => {
  const payload = {
    id: 'hadith-unnamed',
    name: 'كتاب بلا أسماء',
    sections: {},
    hadiths: [
      { number: 1, text: 'أ', section: '', chapterId: '1' },
      { number: 2, text: 'ب', section: '', chapterId: '1' },
      { number: 3, text: 'ج', section: '', chapterId: '2' },
    ],
  };
  const chapters = chaptersOf(payload);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].rows.length, 2);
  assert.equal(chapters[1].rows[0].number, 3);
  assert.equal(chapters[0].name, '', 'an unnamed chapter keeps an empty name so the screen can number it');
});
