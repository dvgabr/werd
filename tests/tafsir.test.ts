import test from 'node:test';
import assert from 'node:assert/strict';

import bundledMuyassar from '../src/data/tafsir-muyassar.json';
import { quranProvider, tafsirProvider } from '../src/content';
import {
  DEFAULT_TAFSIR_SOURCE,
  TAFSIR_SOURCES,
  resolveTafsirSource,
  tafsirSourceById,
  tafsirSurahFile,
  tafsirSurahUrls,
} from '../src/data/tafsir-sources';
import type { TafsirRead } from '../src/types';
import {
  QURAN_AYAH_COUNT,
  groupTafsirBySurah,
  parseTafsirRefId,
  tafsirProgress,
  tafsirReadsBySurah,
  tafsirRefId,
  tafsirResumeAyah,
  tafsirResumeEntry,
  tafsirSourceProgress,
  tafsirSurahNumber,
  tafsirSurahProgress,
} from '../src/lib/tafsir';

const all = tafsirProvider.all();

const read = (tafsirId: string, readAt = '2026-01-01T00:00:00.000Z'): TafsirRead => ({
  id: `tr_${tafsirId}`,
  tafsirId,
  readAt,
  durationSeconds: 0,
  notes: null,
});

test('every bundled tafsir entry resolves to a surah number', () => {
  for (const entry of all) {
    assert.equal(tafsirSurahNumber(entry), Number(entry.ref.split(':')[0]));
    assert.ok(tafsirSurahNumber(entry) > 0);
  }
});

test('grouping by surah keeps mushaf order and covers every bundled entry', () => {
  const surahs = groupTafsirBySurah(all);
  assert.ok(surahs.length > 0);
  assert.deepEqual(
    surahs.map((surah) => surah.number),
    [...surahs.map((surah) => surah.number)].sort((a, b) => a - b),
  );
  assert.equal(
    surahs.reduce((sum, surah) => sum + surah.entries.length, 0),
    all.length,
  );
  // Al-Baqarah is the only surah with more than one bundled ayah.
  const baqarah = surahs.find((surah) => surah.number === 2);
  assert.ok(baqarah);
  assert.equal(baqarah.entries.length, 3);
  assert.equal(baqarah.name, tafsirProvider.forSurah(2)[0].surah);
  assert.equal(groupTafsirBySurah([]).length, 0);
});

test('progress counts distinct read ayat and ignores repeated reads', () => {
  const entries = tafsirProvider.forSurah(2);
  assert.equal(entries.length, 3);

  const empty = tafsirProgress(entries, []);
  assert.deepEqual({ read: empty.read, total: empty.total, percent: empty.percent }, { read: 0, total: 3, percent: 0 });

  const partial = tafsirProgress(entries, [read(entries[0].id), read(entries[0].id)]);
  assert.equal(partial.read, 1);
  assert.equal(partial.percent, 33);

  const full = tafsirProgress(entries, entries.map((entry) => read(entry.id)));
  assert.equal(full.read, 3);
  assert.equal(full.percent, 100);

  assert.deepEqual({ read: 0, total: 0, percent: 0 }, (() => {
    const p = tafsirProgress([], [read('anything')]);
    return { read: p.read, total: p.total, percent: p.percent };
  })());
});

test('reading resumes at the first unread ayah, and ends on the last one', () => {
  const entries = tafsirProvider.forSurah(2);

  assert.equal(tafsirResumeEntry(entries, [])?.id, entries[0].id);
  assert.equal(tafsirResumeEntry(entries, [read(entries[0].id)])?.id, entries[1].id);
  assert.equal(
    tafsirResumeEntry(entries, entries.map((entry) => read(entry.id)))?.id,
    entries[entries.length - 1].id,
  );
  assert.equal(tafsirResumeEntry([], []), null);
});

test('the eight Arabic sources are all described and resolvable', () => {
  assert.equal(TAFSIR_SOURCES.length, 8);
  assert.equal(new Set(TAFSIR_SOURCES.map((source) => source.id)).size, 8);
  for (const source of TAFSIR_SOURCES) {
    assert.ok(source.nameAr.length > 0);
    assert.ok(source.nameEn.length > 0);
    assert.ok(source.authorAr.length > 0);
    assert.ok(source.authorEn.length > 0);
    assert.equal(tafsirSourceById(source.id)?.id, source.id);
  }
  assert.equal(resolveTafsirSource('nope').id, DEFAULT_TAFSIR_SOURCE);
  assert.equal(resolveTafsirSource(undefined).id, DEFAULT_TAFSIR_SOURCE);
  assert.equal(tafsirSourceById('muyassar')?.bundled, true);

  const [primary, fallback] = tafsirSurahUrls('tabari', 2);
  assert.match(primary, /tafsir\/ar\/tabari\/002\.json$/);
  assert.match(fallback, /raw\.githubusercontent\.com\/.*\/tafsir\/ar\/tabari\/002\.json$/);
  assert.equal(tafsirSurahFile(1), '001.json');
  assert.equal(tafsirSurahFile(114), '114.json');
});

test('composite tafsir ids round-trip and reject malformed values', () => {
  const id = tafsirRefId('ibn-kathir', 2, 255);
  assert.equal(id, 'tf:ibn-kathir:2:255');
  assert.deepEqual(parseTafsirRefId(id), { sourceId: 'ibn-kathir', surah: 2, ayah: 255 });

  assert.equal(parseTafsirRefId(null), null);
  assert.equal(parseTafsirRefId(''), null);
  assert.equal(parseTafsirRefId('t2_255'), null, 'legacy ids are left untouched');
  assert.equal(parseTafsirRefId('tf:muyassar:0:1'), null);
  assert.equal(parseTafsirRefId('tf:muyassar:115:1'), null);
  assert.equal(parseTafsirRefId('tf:muyassar:1:0'), null);
});

test('source progress counts distinct ayat, not repeated reads or other sources', () => {
  assert.equal(QURAN_AYAH_COUNT, 6236);

  const reads = [
    read(tafsirRefId('muyassar', 2, 255)),
    read(tafsirRefId('muyassar', 2, 255)),
    read(tafsirRefId('muyassar', 2, 1)),
    read(tafsirRefId('tabari', 2, 255)),
  ];
  const muyassar = tafsirSourceProgress(reads, 'muyassar');
  assert.equal(muyassar.read, 2);
  assert.equal(muyassar.total, 6236);
  assert.equal(muyassar.percent, 0);
  assert.equal(tafsirSourceProgress(reads, 'tabari').read, 1);
  assert.equal(tafsirSourceProgress(reads, 'jalalayn').read, 0);
});

test('surah progress and resume position only use the selected source', () => {
  const ayahCount = quranProvider.surah(2)?.ayahs.length ?? 0;
  assert.ok(ayahCount > 200);

  const reads = [
    read(tafsirRefId('saadi', 2, 1)),
    read(tafsirRefId('saadi', 2, 2)),
    read(tafsirRefId('saadi', 2, 2)),
    read(tafsirRefId('tabari', 2, 1)),
  ];

  const saadi = tafsirSurahProgress(reads, 'saadi', 2, ayahCount);
  assert.equal(saadi.read, 2);
  assert.equal(saadi.total, ayahCount);
  assert.equal(saadi.readAyahs.has(1), true);
  assert.equal(saadi.readAyahs.has(2), true);
  assert.equal(saadi.readAyahs.has(3), false);
  assert.equal(tafsirResumeAyah(reads, 'saadi', 2, ayahCount), 3);
  assert.equal(tafsirResumeAyah(reads, 'tabari', 2, ayahCount), 2);
  assert.equal(tafsirResumeAyah(reads, 'jalalayn', 2, ayahCount), 1);

  const bySurah = tafsirReadsBySurah(reads, 'saadi');
  assert.equal(bySurah.get(2)?.size, 2);
  assert.equal(bySurah.get(1), undefined);
});

test('a finished surah resumes on its last ayah', () => {
  const ayahCount = quranProvider.surah(1)?.ayahs.length ?? 0;
  const reads = Array.from({ length: ayahCount }, (_, index) => read(tafsirRefId('muyassar', 1, index + 1)));
  const progress = tafsirSurahProgress(reads, 'muyassar', 1, ayahCount);
  assert.equal(progress.read, ayahCount);
  assert.equal(progress.percent, 100);
  assert.equal(tafsirResumeAyah(reads, 'muyassar', 1, ayahCount), ayahCount);
  assert.equal(tafsirResumeAyah([], 'muyassar', 1, 0), null);
});


test('the bundled Muyassar tafsir covers every ayah of the mushaf', () => {
  const bundled = bundledMuyassar as Record<string, Record<string, string>>;
  assert.equal(Object.keys(bundled).length, 114);
  let counted = 0;
  for (const surah of quranProvider.surahs) {
    const ayahs = bundled[String(surah.n)];
    assert.ok(ayahs, `surah ${surah.n} is present`);
    assert.equal(Object.keys(ayahs).length, surah.ayahs.length, `surah ${surah.n} ayah count`);
    for (let ayah = 1; ayah <= surah.ayahs.length; ayah += 1) {
      assert.ok((ayahs[String(ayah)] ?? '').trim().length > 0, `surah ${surah.n}:${ayah} has text`);
    }
    counted += surah.ayahs.length;
  }
  assert.equal(counted, QURAN_AYAH_COUNT);
});
