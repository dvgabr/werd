import test from 'node:test';
import assert from 'node:assert/strict';

import { quranProvider, surahDisplayName, surahLabel } from '../src/content/quran';
import { normalizeArabic } from '../src/lib/arabic';

/**
 * Display names for the surah list (Stage 6 §10). The Uthmani spelling with case
 * endings stays in the text; the menu shows the everyday form.
 */

test('V1: the everyday name drops the case endings and keeps the meaning', () => {
  assert.equal(surahDisplayName('ٱلْفَاتِحَةِ'), 'الفاتحة');
  assert.equal(surahDisplayName('ٱلْبَقَرَةِ'), 'البقرة');
  assert.equal(surahDisplayName('ٱلْإِخْلَاصِ'), 'الإخلاص');
  assert.equal(surahDisplayName('يس'), 'يس');
  assert.equal(surahDisplayName('طه'), 'طه');
});

test('V2: every one of the 114 surahs has a name, and none keeps a diacritic', () => {
  for (let n = 1; n <= 114; n += 1) {
    const label = surahLabel(n);
    assert.ok(label.length > 1, `surah ${n} has a name`);
    assert.doesNotMatch(label, /[\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u0671]/, `surah ${n} (${label}) has no diacritics`);
  }
});

test('V3: searching by the everyday name still finds the surah', () => {
  const byName = quranProvider.search('الفاتحة');
  assert.ok(byName.some((s) => s.n === 1), 'الفاتحة finds the first surah');
  const byOther = quranProvider.search('البقرة');
  assert.ok(byOther.some((s) => s.n === 2));
  assert.equal(quranProvider.search('2')[0].n, 2, 'a number still finds it');
});

test('V4: the verse text itself is untouched by the name change', () => {
  const fatiha = quranProvider.surah(1)!;
  assert.ok(!fatiha.ayahs[0][0].includes('\uFEFF'), 'no BOM at the start of the first ayah');
  assert.ok(
    normalizeArabic(fatiha.ayahs[0][0]).startsWith('بسم'),
    'the first ayah still starts with the basmala',
  );
  assert.equal(fatiha.ayahs.length, 7);
});

test('V5: the bundled text is the QPC Hafs text, each ayah ending with its own number', () => {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const toArabic = (value: number) =>
    String(value)
      .split('')
      .map((digit) => arabicDigits[Number(digit)])
      .join('');
  let ayahs = 0;
  for (const surah of quranProvider.surahs) {
    surah.ayahs.forEach((row, index) => {
      ayahs += 1;
      assert.ok(
        row[0].trimEnd().endsWith(toArabic(index + 1)),
        `surah ${surah.n} ayah ${index + 1} ends with its number`,
      );
    });
  }
  assert.equal(ayahs, 6236);
  assert.equal(quranProvider.surahs.length, 114);
});
