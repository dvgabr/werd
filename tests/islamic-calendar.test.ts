import test from 'node:test';
import assert from 'node:assert/strict';

import { calculatedHijriLabel, occasionsForDate, occasionsOn } from '../src/lib/islamic-calendar';
import { toHijri } from '../src/lib/hijri';

test('the main occasions fall on their Hijri days and are always marked calculated', () => {
  const ramadan = occasionsOn({ year: 1448, month: 9, day: 1 });
  assert.equal(ramadan[0]?.id, 'ramadan-start');
  assert.equal(ramadan[0]?.confirmation, 'calculated');

  assert.equal(occasionsOn({ year: 1448, month: 10, day: 1 })[0]?.id, 'eid-fitr');
  assert.equal(occasionsOn({ year: 1448, month: 12, day: 9 })[0]?.id, 'arafah');
  assert.equal(occasionsOn({ year: 1448, month: 12, day: 10 })[0]?.id, 'eid-adha');
  assert.equal(occasionsOn({ year: 1448, month: 1, day: 10 })[0]?.id, 'ashura');
});

test('white days are every 13th, 14th and 15th, and nothing else is invented', () => {
  for (const day of [13, 14, 15]) {
    assert.ok(occasionsOn({ year: 1448, month: 4, day }).some((o) => o.id === 'white-days'));
  }
  assert.equal(occasionsOn({ year: 1448, month: 4, day: 12 }).length, 0);
  assert.equal(occasionsOn({ year: 1448, month: 4, day: 16 }).length, 0);
});

test('the last ten nights of Ramadan are offered as candidates, not as a fixed date', () => {
  const night = occasionsOn({ year: 1448, month: 9, day: 27 });
  assert.ok(night.some((o) => o.id === 'last-ten-nights'));
  assert.equal(night.find((o) => o.id === 'last-ten-nights')?.type, 'night');
  assert.equal(occasionsOn({ year: 1448, month: 9, day: 22 }).some((o) => o.id === 'last-ten-nights'), false, 'even nights are not listed');
});

test('a real date resolves through the same Hijri conversion the app uses', () => {
  const date = new Date('2026-12-11T12:00:00');
  const hijri = toHijri(date, 0);
  assert.deepEqual(occasionsForDate(date, 0), occasionsOn(hijri));
  const label = calculatedHijriLabel(date, 'ar', 0);
  assert.ok(label.includes('محسوب'), 'the label always says the date is calculated');
});
