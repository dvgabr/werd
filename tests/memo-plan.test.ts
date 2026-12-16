import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PORTION_PAGES,
  perDayAyahs,
  sanitizeMemoPlan,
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

test('M1: every portion is a share of one page, and a hizb is ten of them', () => {
  // The labels are page fractions: a quarter of a page, half a page, a page.
  assert.equal(PORTION_PAGES.quarter, 0.25);
  assert.equal(PORTION_PAGES.half, 0.5);
  assert.equal(PORTION_PAGES.page, 1);
  assert.equal(PORTION_PAGES.twoPages, 2);
  assert.equal(PORTION_PAGES.hizb, 10);
  // A quarter page must not be read as a quarter hizb, which was 2.5 pages.
  assert.ok(PORTION_PAGES.quarter < PORTION_PAGES.page);
  assert.ok(PORTION_PAGES.half < PORTION_PAGES.page);
});

test('M1b: each portion needs the days its pages take, in Al-Mulk and Al-Baqarah', () => {
  // Al-Mulk spans three mushaf pages and Al-Baqarah forty-eight, so the days a
  // surah needs are its pages divided by the portion, never fewer.
  const mulk = surahPages(67);
  const baqarah = surahPages(2);
  assert.equal(mulk, 3);
  assert.equal(baqarah, 48);
  const expected: [Parameters<typeof daysForSurah>[2], number, number][] = [
    ['quarter', 12, 192],
    ['half', 6, 96],
    ['page', 3, 48],
    ['twoPages', 2, 24],
    ['hizb', 1, 5],
  ];
  for (const [unit, mulkDays, baqarahDays] of expected) {
    assert.equal(daysForSurah(67, 1, unit), mulkDays, `Al-Mulk at ${unit}`);
    assert.equal(daysForSurah(2, 1, unit), baqarahDays, `Al-Baqarah at ${unit}`);
    // The rule behind the numbers: pages divided by the portion, rounded up.
    assert.equal(mulkDays, Math.ceil(mulk / PORTION_PAGES[unit]), `Al-Mulk pages at ${unit}`);
    assert.equal(baqarahDays, Math.ceil(baqarah / PORTION_PAGES[unit]), `Al-Baqarah pages at ${unit}`);
  }
});

test('M1c: a quarter-page day covers a quarter of a page, not a whole one', () => {
  // Ten ayat to a page in Al-Mulk: a quarter page is two and a half ayat, so the
  // days alternate two and three ayat instead of taking ten a day.
  const days = memoPlanDays(plan({ surah: 67, unit: 'quarter' }), 4);
  assert.deepEqual(
    days.map((d) => d.toAyah - d.fromAyah + 1),
    [2, 3, 2, 3],
  );
  // And the plan finishes the surah in twelve days, not two.
  let taken = 0;
  const all = memoPlanDays(plan({ surah: 67, unit: 'quarter' }), 12);
  for (const d of all) taken += d.toAyah - d.fromAyah + 1;
  assert.equal(taken, surahLength(67));
  assert.equal(all[all.length - 1].endsSurah, true);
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

test('M9: a plan can be set by a count of ayat a day instead of a portion', () => {
  // Five ayat a day finishes Al-Mulk (30 ayat) in six days, and Al-Baqarah in 58.
  assert.equal(daysForSurah(67, 1, 'page', 5), 6);
  assert.equal(daysForSurah(2, 1, 'page', 5), Math.ceil(surahLength(2) / 5));
  const days = memoPlanDays(plan({ surah: 67, mode: 'ayahs', ayahsPerDay: 5 }), 6);
  assert.deepEqual(days.map((d) => d.toAyah - d.fromAyah + 1), [5, 5, 5, 5, 5, 5]);
  assert.equal(days[days.length - 1].endsSurah, true);
  // The ayah count wins over the portion while that mode is on.
  assert.equal(perDayAyahs(67, { unit: 'hizb', mode: 'ayahs', ayahsPerDay: 4 }), 4);
  assert.equal(perDayAyahs(67, { unit: 'hizb' }), 100);
});

test('M10: the chosen way of setting the portion survives a reload', () => {
  const byAyahs = sanitizeMemoPlan({ startDate: '2026-12-16', daysPerWeek: 5, unit: 'page', surah: 67, fromAyah: 1, mode: 'ayahs', ayahsPerDay: 7 });
  assert.equal(byAyahs?.mode, 'ayahs');
  assert.equal(byAyahs?.ayahsPerDay, 7);
  const byPortion = sanitizeMemoPlan({ startDate: '2026-12-16', daysPerWeek: 5, unit: 'quarter', surah: 67, fromAyah: 1 });
  assert.equal(byPortion?.mode, 'portion');
  assert.equal(byPortion?.ayahsPerDay, undefined);
  // An out-of-range count is clamped to the surah, never trusted as typed.
  const clamped = sanitizeMemoPlan({ startDate: '2026-12-16', daysPerWeek: 7, unit: 'page', surah: 67, fromAyah: 1, mode: 'ayahs', ayahsPerDay: 9999 });
  assert.equal(clamped?.ayahsPerDay, surahLength(67));
});
