import test from 'node:test';
import assert from 'node:assert/strict';

import { isKahfTime, KAHF_SURAH } from '../src/lib/kahf';
import { scheduleFor, type PrayerConfig } from '../src/lib/prayer';

const cairo: PrayerConfig = { lat: 30.0444, lon: 31.2357, method: 'egyptian', madhab: 'shafi', highLat: 'none' };

const THURSDAY = new Date(2026, 11, 17, 12, 0, 0);
const FRIDAY = new Date(2026, 11, 18, 12, 0, 0);
const SATURDAY = new Date(2026, 11, 19, 12, 0, 0);
const WEDNESDAY = new Date(2026, 11, 16, 12, 0, 0);

const minutesAround = (day: Date, deltaMinutes: number) =>
  new Date(scheduleFor(day, cairo).maghrib.getTime() + deltaMinutes * 60000);

test('the card opens at Thursday’s Maghrib and closes at Friday’s', () => {
  assert.equal(THURSDAY.getDay(), 4);
  assert.equal(FRIDAY.getDay(), 5);
  assert.equal(SATURDAY.getDay(), 6);
  assert.equal(WEDNESDAY.getDay(), 3);
  assert.equal(isKahfTime(cairo, minutesAround(THURSDAY, -1)), false, 'Thursday before Maghrib is still Thursday');
  assert.equal(isKahfTime(cairo, minutesAround(THURSDAY, 1)), true, 'Thursday night is «ليلة الجمعة»');
  assert.equal(isKahfTime(cairo, new Date(2026, 11, 18, 0, 30, 0)), true, 'after midnight it is still the same night');
  assert.equal(isKahfTime(cairo, new Date(2026, 11, 18, 12, 0, 0)), true, 'Friday midday is inside');
  assert.equal(isKahfTime(cairo, minutesAround(FRIDAY, -1)), true, 'right up to Friday’s Maghrib');
  assert.equal(isKahfTime(cairo, minutesAround(FRIDAY, 1)), false, 'Friday after Maghrib the day is over');
});

test('no other day shows the card, even after Maghrib', () => {
  assert.equal(isKahfTime(cairo, new Date(2026, 11, 19, 12, 0, 0)), false, 'Saturday midday');
  assert.equal(isKahfTime(cairo, minutesAround(SATURDAY, 60)), false, 'Saturday night');
  assert.equal(isKahfTime(cairo, minutesAround(WEDNESDAY, 60)), false, 'Wednesday night');
});

test('the boundaries follow the app’s own prayer times, not a fixed clock', () => {
  // The same wall-clock moment is inside or outside depending on where he is,
  // because Maghrib itself moves with the coordinates.
  const evening = new Date(2026, 11, 17, 17, 0, 0);
  const cairoMaghrib = scheduleFor(evening, cairo).maghrib;
  const alexandria: PrayerConfig = { ...cairo, lon: 29.9187 };
  const alexMaghrib = scheduleFor(evening, alexandria).maghrib;
  assert.notEqual(cairoMaghrib.getTime(), alexMaghrib.getTime());
  const between = new Date(Math.min(cairoMaghrib.getTime(), alexMaghrib.getTime()) + 1000);
  assert.equal(isKahfTime(cairo, between), between.getTime() >= cairoMaghrib.getTime());
  assert.equal(isKahfTime(alexandria, between), between.getTime() >= alexMaghrib.getTime());
});

test('the card opens the app’s own surah number for Al-Kahf', () => {
  assert.equal(KAHF_SURAH, 18);
});
