import test from 'node:test';
import assert from 'node:assert/strict';

import { fromHijri, toHijri } from '../src/lib/hijri';
import { upcomingOccasions } from '../src/lib/islamic-calendar';

test('a Hijri date turns back into the Gregorian day it came from', () => {
  const day = new Date(2027, 4, 20);
  day.setHours(0, 0, 0, 0);
  const hijri = toHijri(day);
  const back = fromHijri(hijri);
  assert.ok(back, 'the table knows this Hijri month');
  assert.equal(back.getTime(), day.getTime());
});

test('the occasions ahead are ordered by how near they are, none in the past', () => {
  const from = new Date(2027, 0, 15);
  const rows = upcomingOccasions(from, 12);
  assert.ok(rows.length > 0, 'there is always something ahead');
  for (let at = 1; at < rows.length; at += 1) {
    assert.ok(rows[at].daysAway >= rows[at - 1].daysAway, 'nearest first');
  }
  for (const row of rows) assert.ok(row.daysAway >= 0, 'nothing behind today');
});

test('every occasion lands on the Hijri day it names, in a year still ahead', () => {
  const from = new Date(2027, 0, 15);
  const rows = upcomingOccasions(from, 12);
  const year = toHijri(from).year;
  for (const row of rows) {
    assert.ok(row.hijri.year === year || row.hijri.year === year + 1, 'this year or the next one');
    const back = toHijri(row.date);
    assert.equal(back.month, row.hijri.month);
    assert.equal(back.day, row.hijri.day);
    assert.equal(back.year, row.hijri.year);
  }
});

test('the year ahead carries Ramadan, both Eids, Arafah and Ashura', () => {
  const ids = new Set(upcomingOccasions(new Date(2027, 0, 15), 20).map((row) => row.occasion.id));
  for (const id of ['ramadan-start', 'eid-fitr', 'arafah', 'eid-adha', 'ashura', 'tasua', 'six-shawwal', 'shaaban-mid']) {
    assert.ok(ids.has(id), `${id} is ahead`);
  }
});

test('the list runs into next Hijri year rather than running dry', () => {
  const from = new Date(2027, 0, 15);
  const rows = upcomingOccasions(from, 20);
  const years = new Set(rows.map((row) => row.hijri.year));
  assert.ok(years.size >= 2, 'both this Hijri year and the next one are represented');
});
