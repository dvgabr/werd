import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LINES_PER_PAGE,
  PORTION_LINES,
  PORTION_PAGES,
  ayahLine,
  linesFrom,
  perDayAyahs,
  sanitizeMemoPlan,
  ayahsPerPage,
  daysForSurah,
  memoPlanDays,
  portionAyahs,
  studyWeekdays,
  surahLength,
  surahLines,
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

test('M1: portions are measured in lines, fifteen to a Madani page', () => {
  assert.equal(LINES_PER_PAGE, 15);
  assert.equal(PORTION_LINES.quarter, 4);
  assert.equal(PORTION_LINES.half, 7.5);
  assert.equal(PORTION_LINES.page, 15);
  assert.equal(PORTION_LINES.twoPages, 30);
  assert.equal(PORTION_LINES.hizb, 150);
  // The page view of the same portions stays consistent with the lines.
  assert.equal(PORTION_PAGES.page, 1);
  assert.equal(PORTION_PAGES.hizb, 10);
  assert.ok(PORTION_PAGES.quarter < PORTION_PAGES.page);
  assert.ok(PORTION_PAGES.half < PORTION_PAGES.page);
});

test('M1b: a surah is measured from its first ayah to its last, not in whole pages', () => {
  // Al-Mulk starts at the top of its first page and ends partway down the third,
  // so it is 42 lines, not three full pages of 45.
  assert.equal(surahLines(67), 42);
  assert.equal(surahLines(67) % LINES_PER_PAGE !== 0, true);
  // Al-Fatiha is eleven lines, not a whole page.
  assert.equal(surahLines(1), 11);
  assert.equal(linesFrom(67, 1), 42);
  assert.ok(ayahLine(67, 30) > ayahLine(67, 1));
  assert.ok(ayahLine(2, 1) > ayahLine(1, 1));
});

test('M1c: each portion needs the days its lines take, in Al-Mulk and Al-Baqarah', () => {
  const mulk = surahLines(67);
  const baqarah = surahLines(2);
  const expected: [Parameters<typeof daysForSurah>[2], number, number][] = [
    ['quarter', 11, 179],
    ['half', 6, 96],
    ['page', 3, 48],
    ['twoPages', 2, 24],
    ['hizb', 1, 5],
  ];
  for (const [unit, mulkDays, baqarahDays] of expected) {
    assert.equal(daysForSurah(67, 1, unit), mulkDays, `Al-Mulk at ${unit}`);
    assert.equal(daysForSurah(2, 1, unit), baqarahDays, `Al-Baqarah at ${unit}`);
    assert.equal(mulkDays, Math.ceil(mulk / PORTION_LINES[unit]), `Al-Mulk lines at ${unit}`);
    assert.equal(baqarahDays, Math.ceil(baqarah / PORTION_LINES[unit]), `Al-Baqarah lines at ${unit}`);
  }
});

test('M1d: a quarter-page day covers four lines, so Al-Mulk takes eleven days', () => {
  const days = memoPlanDays(plan({ surah: 67, unit: 'quarter' }), 11);
  assert.equal(days.length, 11);
  assert.equal(days[days.length - 1].endsSurah, true);
  let taken = 0;
  for (const d of days) taken += d.toAyah - d.fromAyah + 1;
  assert.equal(taken, surahLength(67));
  // Four lines out of forty-two is under three ayat a day in this surah, so no
  // single day may swallow the whole surah.
  for (const d of days) assert.ok(d.toAyah - d.fromAyah + 1 < surahLength(67));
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
  // Without the ayah mode the portion decides, and a hizb covers the whole surah.
  assert.equal(perDayAyahs(67, { unit: 'hizb' }), portionAyahs(67, 'hizb'));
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
