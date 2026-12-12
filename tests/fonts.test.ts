import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_FONT, DEFAULT_QURAN_FONT, FONT_OPTIONS, QURAN_FONT_OPTIONS, fontFamilyFor, fontOption } from '../src/theme/fonts';

const ROOT = join(import.meta.dirname, '..');

test('F1: every bundled typeface has its file, a licence and a recorded source', () => {
  const licences = readFileSync(join(ROOT, 'FONTS.md'), 'utf8');
  for (const option of FONT_OPTIONS) {
    for (const family of [option.regular, option.medium, option.semibold]) {
      assert.ok(family.length > 0, `${option.key} has a family for every weight`);
    }
    assert.equal(option.license, 'OFL-1.1', `${option.key} is under an open licence`);
    assert.ok(option.source.length > 3, `${option.key} records where it came from`);
  }
  // The files the app loads must exist in assets.
  const required = [
    'IBMPlexSansArabic-Regular.ttf',
    'IBMPlexSansArabic-Medium.ttf',
    'IBMPlexSansArabic-SemiBold.ttf',
    'Cairo.ttf',
    'Amiri-Regular.ttf',
    'Amiri-Bold.ttf',
    'ArefRuqaa-Regular.ttf',
    'ArefRuqaa-Bold.ttf',
    'AmiriQuran.ttf',
    'UthmanicHafs_V22.ttf',
  ];
  for (const file of required) assert.ok(existsSync(join(ROOT, 'assets/fonts', file)), `${file} is bundled`);
  assert.ok(licences.includes('OFL-1.1'));
  assert.ok(/Khalid Art/.test(licences), 'the excluded font and the reason are recorded');
});

test('F2: the picker offers the default, Cairo, a reading naskh and a display face', () => {
  const keys = FONT_OPTIONS.map((o) => o.key);
  assert.deepEqual(keys, ['plex', 'cairo', 'amiri', 'aref']);
  assert.equal(fontOption(undefined).key, DEFAULT_FONT);
  assert.equal(fontOption('cairo').regular, 'Cairo');
  assert.equal(fontFamilyFor('amiri', 'semibold'), 'AmiriTextBold');
  assert.equal(fontFamilyFor('plex', 'regular'), 'PlexRegular');
  assert.equal(QURAN_FONT_OPTIONS.length, 2, 'Quran text has its own face, separate from the UI font');
  assert.equal(QURAN_FONT_OPTIONS.find((o) => o.key === DEFAULT_QURAN_FONT)?.family, 'Hafs');
});

test('F3: the app loads every font it references', () => {
  const layout = readFileSync(join(ROOT, 'app/_layout.tsx'), 'utf8');
  for (const family of ['Cairo', 'AmiriText', 'AmiriTextBold', 'ArefRuqaa', 'ArefRuqaaBold', 'AmiriQuran', 'Hafs']) {
    assert.ok(layout.includes(`${family}: require(`), `${family} is registered in useFonts`);
  }
});
