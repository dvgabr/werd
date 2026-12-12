import test from 'node:test';
import assert from 'node:assert/strict';

import { pageLayout, SURAHS } from '../src/lib/mushaf';
import { hasTajweedData, tajweedRuns, wordTajweedClasses } from '../src/lib/tajweed';

const MARKER = /^[\u06D6-\u06DC\u06DE\u06E9\u06DD]+$/;

test('every ayah has tajweed classes that line up with its words', () => {
  let checked = 0;
  for (const surah of SURAHS) {
    surah.ayahs.forEach((ayah, index) => {
      const ayahNumber = index + 1;
      assert.ok(hasTajweedData(surah.n, ayahNumber), `${surah.n}:${ayahNumber} has tajweed data`);
      const words = ayah[0].split(/\s+/).filter(Boolean);
      words.forEach((word, wordIndex) => {
        const classes = wordTajweedClasses(surah.n, ayahNumber, wordIndex + 1);
        if (MARKER.test(word)) {
          assert.equal(classes, '', `${surah.n}:${ayahNumber} marker ${word}`);
        } else {
          assert.equal(classes.length, word.length, `${surah.n}:${ayahNumber} word ${wordIndex + 1}`);
          assert.ok(!classes.includes('!'), `${surah.n}:${ayahNumber} word ${wordIndex + 1} is resolved`);
        }
        checked += 1;
      });
    });
  }
  assert.ok(checked > 80000, 'the whole mushaf was checked');
});

test('a page word carries its ayah and word position so its tajweed can be found', () => {
  const lines = pageLayout(1).filter((line) => line.kind === 'text');
  const first = lines.flatMap((line) => (line.kind === 'text' ? line.words : []))[0];
  assert.deepEqual(
    { surah: first.surah, ayah: first.ayah, word: first.word },
    { surah: 1, ayah: 1, word: 1 },
  );
  assert.equal(first.tajweed, wordTajweedClasses(1, 1, 1));
});

test('known rules are coloured: silent wasla, madd, and qalqalah', () => {
  const wasla = wordTajweedClasses(1, 1, 2);
  assert.ok(wasla.includes('s'), 'the alif wasla in ٱللَّهِ is silent');

  const madd = wordTajweedClasses(1, 7, 1);
  assert.ok(madd.includes('m'), 'the madd in صِرَٰطَ is marked');

  const qalqalah = wordTajweedClasses(112, 1, 4);
  assert.ok(qalqalah.includes('q'), 'the qalqalah in أَحَدٌ is marked');
});

test('colour runs preserve the exact word, including its diacritics', () => {
  const word = SURAHS[0].ayahs[0][0].split(/\s+/)[0];
  const classes = wordTajweedClasses(1, 1, 1);
  const runs = tajweedRuns(word, classes);
  assert.equal(runs.map((run) => run.text).join(''), word);
  assert.ok(runs.every((run) => run.text.length > 0));
});

test('a missing word falls back to a local reader without changing the text', () => {
  const word = 'قُلْ هُوَ ٱللَّهُ أَحَدٌ';
  const runs = tajweedRuns(word, undefined);
  assert.equal(runs.map((run) => run.text).join(''), word);
});
