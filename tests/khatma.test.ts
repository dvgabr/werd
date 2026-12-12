import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KHATMA_PAGES,
  khatmaPagesPerDay,
  khatmaPortionRecords,
  khatmaPortionVerses,
  khatmaSchedule,
  khatmaStats,
  type KhatmaDay,
} from '../src/lib/khatma';

const plan = (days: number, startDate = '2026-12-12', completed: number[] = []) => ({
  id: 'khatma-test',
  startDate,
  days,
  createdAt: '2026-12-12T08:00:00.000Z',
  completed,
});

test('a 30-day khatma follows the Quran’s juz, not a page average', () => {
  const schedule = khatmaSchedule(plan(30));
  assert.equal(schedule.length, 30);
  assert.equal(schedule[0].fromPage, 1);
  assert.equal(schedule[0].toPage, 21);
  assert.equal(schedule[schedule.length - 1].toPage, KHATMA_PAGES);
  assert.deepEqual(schedule.map((d) => d.juz), Array.from({ length: 30 }, (_, i) => i + 1));
  assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
  for (let i = 1; i < schedule.length; i += 1) {
    assert.equal(schedule[i].fromPage, schedule[i - 1].toPage + 1);
  }
  // The parts differ in length, which is the point of following them.
  assert.deepEqual(khatmaPagesPerDay(30), { min: 19, max: 23 });
  assert.deepEqual(schedule.map((d) => d.pages), [21, 20, 20, 20, 20, 19, 21, 20, 20, 19, 21, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 23]);
});

test('a 30-day khatma starts each juz on its real first page', () => {
  const schedule = khatmaSchedule(plan(30));
  assert.deepEqual(
    schedule.map((d) => d.fromPage),
    [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582],
  );
});

test('the remainder goes to the first days, not the last', () => {
  const schedule = khatmaSchedule(plan(7));
  assert.deepEqual(schedule.map((d) => d.pages), [87, 87, 86, 86, 86, 86, 86]);
  assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
});

test('any duration other than 30 days is still an even page split', () => {
  for (const days of [29, 31]) {
    const schedule = khatmaSchedule(plan(days));
    assert.equal(schedule.length, days);
    assert.ok(schedule.every((d) => d.juz === undefined));
    const sizes = new Set(schedule.map((d) => d.pages));
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.equal(schedule.reduce((sum, d) => sum + d.pages, 0), KHATMA_PAGES);
  }
});

test('one page a day is the longest plan the book can fill', () => {
  const schedule = khatmaSchedule(plan(700));
  assert.equal(schedule.length, KHATMA_PAGES);
  assert.ok(schedule.every((d) => d.pages === 1));
});

test('each day gets a consecutive date from the start date', () => {
  const schedule = khatmaSchedule(plan(3, '2026-12-30'));
  assert.deepEqual(schedule.map((d) => d.date), ['2026-12-30', '2026-12-31', '2027-01-01']);
});

test('progress counts only completed days', () => {
  const stats = khatmaStats(plan(30, '2026-12-12', [1, 2]), '2026-12-14');
  assert.equal(stats.daysDone, 2);
  assert.equal(stats.pagesDone, 41);
  assert.equal(stats.today?.day, 3);
  assert.equal(stats.todayDone, false);
  assert.equal(stats.state, 'active');
  assert.equal(stats.complete, false);

  const done = khatmaStats(plan(30, '2026-12-12', [1, 2, 3]), '2026-12-14');
  assert.equal(done.todayDone, true);
});

test('upcoming and ended plans are not mistaken for today’s portion', () => {
  assert.equal(khatmaStats(plan(3, '2026-12-20'), '2026-12-12').state, 'upcoming');
  assert.equal(khatmaStats(plan(3, '2026-12-20'), '2026-12-12').today, null);
  assert.equal(khatmaStats(plan(3, '2026-12-01'), '2026-12-12').state, 'ended');
  assert.equal(khatmaStats(plan(3, '2026-12-01'), '2026-12-12').today, null);
});

test('a portion that crosses a surah boundary logs records summing to its pages', () => {
  const day: KhatmaDay = { day: 1, date: '2026-12-12', fromPage: 1, toPage: 20, pages: 20 };
  const records = khatmaPortionRecords(day);
  assert.ok(records.some((r) => r.surah === 1), 'al-Fatiha is in the portion');
  assert.ok(records.some((r) => r.surah === 2), 'al-Baqarah is in the portion');
  assert.equal(records.reduce((sum, r) => sum + r.pages, 0), 20);
  for (const r of records) {
    assert.ok(r.ayahStart >= 1 && r.ayahEnd >= r.ayahStart);
    assert.ok(r.pages > 0);
  }
});

test('every generated portion logs exactly its own pages', () => {
  for (const days of [7, 30, 604]) {
    for (const day of khatmaSchedule(plan(days))) {
      const records = khatmaPortionRecords(day);
      assert.equal(
        records.reduce((sum, r) => sum + r.pages, 0),
        day.pages,
        `days=${days}, day=${day.day}, pages=${day.fromPage}–${day.toPage}`,
      );
    }
  }
});

test('a portion counts its ayat once, across surah boundaries too', () => {
  const day: KhatmaDay = { day: 1, date: '2026-12-12', fromPage: 1, toPage: 20, pages: 20 };
  const records = khatmaPortionRecords(day);
  const expected = records.reduce((sum, r) => sum + (r.ayahEnd - r.ayahStart + 1), 0);
  assert.equal(khatmaPortionVerses(day), expected);
  assert.ok(expected > 0, 'a 20-page portion holds ayat');

  for (const days of [7, 30]) {
    for (const portion of khatmaSchedule(plan(days))) {
      assert.ok(khatmaPortionVerses(portion) > 0, `days=${days}, day=${portion.day}`);
    }
  }
});
