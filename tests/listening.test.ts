import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RADIO_STATIONS,
  RECITERS,
  searchReciters,
  STATION_GROUPS,
  SURAH_COUNT,
  clockTime,
  neighbourSurah,
  normalizeArabic,
  searchStations,
  stationsInGroup,
  surahAudioUrl,
} from '../src/data/listening';

test('every station is playable over https and names its provider', () => {
  assert.ok(RADIO_STATIONS.length >= 40, `the catalog is long enough to need grouping (${RADIO_STATIONS.length})`);
  const ids = new Set<string>();
  for (const station of RADIO_STATIONS) {
    assert.match(station.url, /^https:\/\//, `${station.id} streams over https`);
    assert.ok(station.name.trim().length > 0, `${station.id} has a name`);
    assert.ok(station.provider.trim().length > 0, `${station.id} records where it comes from`);
    assert.ok(STATION_GROUPS.includes(station.group), `${station.id} belongs to a known group`);
    assert.ok(!ids.has(station.id), `${station.id} appears once`);
    ids.add(station.id);
  }
});

test('every group the screen renders has at least one station', () => {
  for (const group of STATION_GROUPS) {
    assert.ok(stationsInGroup(group).length > 0, `${group} is not empty`);
  }
});

test('names are unique, so two rows never read the same', () => {
  const seen = new Map<string, string>();
  for (const station of RADIO_STATIONS) {
    const clash = seen.get(station.name);
    assert.equal(clash, undefined, `${station.name} is used by ${clash} and ${station.id}`);
    seen.set(station.name, station.id);
  }
});

test('search ignores hamza, tashkeel and ta marbuta', () => {
  assert.equal(normalizeArabic('أَحْمَد'), 'احمد');
  assert.equal(normalizeArabic('إبراهيم'), 'ابراهيم');
  assert.equal(normalizeArabic('مكة'), 'مكه');
  const found = searchStations('احمد');
  assert.ok(found.some((station) => station.name.includes('أحمد')), 'a bare alef finds a hamza name');
});

test('an empty search returns the whole catalog and a miss returns nothing', () => {
  assert.equal(searchStations('').length, RADIO_STATIONS.length);
  assert.equal(searchStations('   ').length, RADIO_STATIONS.length);
  assert.equal(searchStations('zzzz-not-a-station').length, 0);
});

test('reciters point at the provider folder their surahs live in', () => {
  assert.ok(RECITERS.length >= 100, `there are many reciters (${RECITERS.length})`);
  const ids = new Set<string>();
  for (const reciter of RECITERS) {
    assert.match(reciter.server, /^https:\/\/cdn\.mp3quran\.net\/audio\/[a-z0-9-]+\/r\d+\/$/, `${reciter.id} server`);
    assert.ok(reciter.name.trim().length > 0);
    assert.ok(reciter.riwayah.trim().length > 0);
    assert.ok(!ids.has(reciter.id), `${reciter.id} appears once`);
    ids.add(reciter.id);
  }
});

test('a reciter can be found by name and by riwayah', () => {
  const byName = searchReciters('ماهر');
  assert.ok(byName.length > 0);
  assert.ok(byName.every((reciter) => reciter.name.includes('ماهر')));
  const byRiwayah = searchReciters('ورش');
  assert.ok(byRiwayah.length > 0, 'a riwayah is searchable too');
  assert.equal(searchReciters('').length, RECITERS.length);
  assert.equal(searchReciters('zzzz-nobody').length, 0);
});

test('a surah url is three digits inside the reciter folder', () => {
  const reciter = RECITERS[0];
  assert.equal(surahAudioUrl(reciter, 1), `${reciter.server}001.mp3`);
  assert.equal(surahAudioUrl(reciter, 114), `${reciter.server}114.mp3`);
  // Out-of-range numbers clamp instead of building a url that 404s.
  assert.equal(surahAudioUrl(reciter, 0), `${reciter.server}001.mp3`);
  assert.equal(surahAudioUrl(reciter, 999), `${reciter.server}114.mp3`);
});

test('next and previous stop at the ends instead of wrapping', () => {
  assert.equal(neighbourSurah(1, -1), null);
  assert.equal(neighbourSurah(1, 1), 2);
  assert.equal(neighbourSurah(SURAH_COUNT, 1), null);
  assert.equal(neighbourSurah(SURAH_COUNT, -1), SURAH_COUNT - 1);
});

test('the player clock reads as minutes and seconds', () => {
  assert.equal(clockTime(0), '0:00');
  assert.equal(clockTime(9), '0:09');
  assert.equal(clockTime(75), '1:15');
  assert.equal(clockTime(600), '10:00');
  assert.equal(clockTime(Number.NaN), '0:00');
  assert.equal(clockTime(-4), '0:00');
});
