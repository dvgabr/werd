import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PORTION_PAGES,
  ayahsPerPage,
  daysForSurah,
  memoPlanDays,
  portionAyahs,
  studyWeekdays,
  surahLength,
  surahPages,
} from '../src/lib/memo-plan';

const plan = (patch: Record<string, unknown> = {}) => ({
  startDate: '2026-12-13',
  daysPerWeek: 7,
  unit: 'page' as const,
  surah: 1,
  fromAyah: 1,
  ...patch,
});

test('M1: a hizb is ten pages, so its halves and quarters follow', () => {
  assert.equal(PORTION_PAGES.hizb, 10);
  assert.equal(PORTION_PAGES.half, 5);
  assert.equal(PORTION_PAGES.quarter, 2.5);
  assert.equal(PORTION_PAGES.page, 1);
  assert.equal(PORTION_PAGES.twoPages, 2);
});

test('M2: study days are spread across the week, never piled at its start', () => {
  assert.deepEqual(studyWeekdays(7), [0, 1, 2, 3, 4, 5, 6]);
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const days = studyWeekdays(n);
    assert.equal(days.length, n, `days=${n}`);
    assert.equal(new Set(days).size, n, `days=${n} has no repeats`);
  }
  // Five days a week leaves two rest days apart, not a weekend bolted on.
  const five = studyWeekdays(5);
  assert.ok(five.includes(0) && five.includes(6), 'five days include both ends of the week');
});

test('M3: a page a day walks Fatiha and then Baqarah, without a gap', () => {
  const days = memoPlanDays(plan(), 3);
  assert.equal(days.length, 3);
  assert.deepEqual(
    { surah: days[0].surah, from: days[0].fromAyah, to: days[0].toAyah },
    { surah: 1, from: 1, to: 7 },
  );
  assert.equal(days[0].endsSurah, true, 'Fatiha is one page');
  assert.equal(days[1].surah, 2);
  assert.equal(days[1].fromAyah, 1);
  assert.equal(days[0].date, '2026-12-13');
  assert.equal(days[1].date, '2026-12-14');
});

test('M4: consecutive days never overlap and never skip an ayah', () => {
  const days = memoPlanDays(plan({ surah: 2, unit: 'quarter' }), 12);
  for (let i = 1; i < days.length; i += 1) {
    const prev = days[i - 1];
    const next = days[i];
    if (next.surah === prev.surah) {
      assert.equal(next.fromAyah, prev.toAyah + 1, `day ${i + 1} follows day ${i}`);
    } else {
      assert.equal(next.surah, prev.surah + 1);
      assert.equal(next.fromAyah, 1);
    }
  }
});

test('M5: a bigger portion covers more ayat in the same surah', () => {
  const length = surahLength(2);
  assert.ok(length > 0);
  const pages = surahPages(2);
  assert.ok(pages > 0);
  assert.ok(ayahsPerPage(2) > 0);
  assert.ok(portionAyahs(2, 'quarter') < portionAyahs(2, 'half'));
  assert.ok(portionAyahs(2, 'half') < portionAyahs(2, 'hizb'));
  assert.ok(portionAyahs(2, 'page') >= 1);
});

test('M6: rest days are skipped, and the plan only lands on its study days', () => {
  const studyDays = new Set(studyWeekdays(3));
  const days = memoPlanDays(plan({ daysPerWeek: 3 }), 6);
  assert.equal(days.length, 6);
  for (const day of days) {
    const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
    assert.ok(studyDays.has(weekday), `${day.date} is a study day`);
  }
  // Six study days at three a week cannot fit in one week.
  const first = new Date(`${days[0].date}T00:00:00`).getTime();
  const last = new Date(`${days[5].date}T00:00:00`).getTime();
  assert.ok((last - first) / 86400000 >= 7, 'six study days span more than one week');
});

test('M7: the plan stops at the end of the Quran instead of running past it', () => {
  const days = memoPlanDays(plan({ surah: 114, fromAyah: 1, unit: 'hizb' }), 5);
  assert.equal(days.length, 1);
  assert.equal(days[0].surah, 114);
  assert.equal(days[0].toAyah, 6);
  assert.equal(days[0].endsSurah, true);
});

test('M8: days for a surah match the portion he chose', () => {
  const pages = daysForSurah(2, 1, 'page');
  const perDay = portionAyahs(2, 'page');
  assert.equal(pages, Math.ceil(surahLength(2) / perDay));
  assert.ok(daysForSurah(2, 1, 'hizb') < pages, 'a hizb a day needs fewer days than a page a day');
  assert.equal(daysForSurah(114, 1, 'page'), 1);
});
