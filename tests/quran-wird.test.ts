import test from 'node:test';
import assert from 'node:assert/strict';

import { activeWird, normaliseQuranUnit, wirdValue } from '../src/lib/quran-wird';
import { khatmaPortionVerses, khatmaSchedule } from '../src/lib/khatma';
import type { KhatmaPlan, QuranRecord, Settings } from '../src/types';

const settings = (over: Partial<Settings> = {}): Settings =>
  ({ quranGoal: 5, quranUnit: 'pages', khatma: null, ...over }) as Settings;

const khatma = (startDate: string, days: number, completed: number[] = []): KhatmaPlan => ({
  id: 'khatma-test',
  startDate,
  days,
  createdAt: `${startDate}T08:00:00.000Z`,
  completed,
});

const record = (date: string, pages = 1, ayahStart = 1, ayahEnd = 5): QuranRecord => ({
  id: `r-${date}-${ayahStart}`,
  date,
  surah: 2,
  ayahStart,
  ayahEnd,
  pages,
  minutes: 0,
  kind: 'reading',
  notes: null,
});

test('without a khatma the focus is the day’s goal and its logged reading', () => {
  const focus = activeWird([record('2026-12-11', 2)], settings(), '2026-12-12');
  assert.equal(focus.source, 'goal');
  assert.equal(focus.target, 5);
  assert.equal(focus.done, 0);
  assert.equal(focus.percent, 0);
  assert.equal(focus.delayDays, 1, 'one day passed without a reading');
  assert.equal(focus.state, 'active');
});

test('the verses goal counts ayat, not pages', () => {
  const focus = activeWird(
    [record('2026-12-12', 2, 10, 16)],
    settings({ quranUnit: 'verses', quranGoal: 7 }),
    '2026-12-12',
  );
  assert.equal(focus.unit, 'verses');
  assert.equal(focus.done, 7);
  assert.equal(focus.target, 7);
  assert.equal(focus.percent, 100);
  assert.equal(focus.state, 'done');
});

test('a missed khatma day stays the focus and reports how late it is', () => {
  const plan = khatma('2026-12-01', 30, [1, 2]);
  const schedule = khatmaSchedule(plan);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-12');

  assert.equal(focus.source, 'khatma');
  assert.equal(focus.day, 3, 'the next unfinished day after the last session');
  assert.equal(focus.date, '2026-12-03');
  assert.equal(focus.delayDays, 9);
  assert.equal(focus.state, 'late');
  assert.equal(focus.pages, schedule[2].pages);
  assert.equal(focus.verses, khatmaPortionVerses(schedule[2]));
  assert.equal(focus.target, schedule[2].pages);
  assert.equal(focus.done, 0);
});

test('the focus does not jump ahead when a later day was completed first', () => {
  const plan = khatma('2026-12-01', 30, [1, 3]);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-10');
  assert.equal(focus.day, 2, 'day two is still the gap, even with day three done');
  assert.equal(focus.delayDays, 8);
});

test('today’s portion is active, not late', () => {
  const plan = khatma('2026-12-10', 30, [1, 2]);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-12');
  assert.equal(focus.day, 3);
  assert.equal(focus.date, '2026-12-12');
  assert.equal(focus.delayDays, 0);
  assert.equal(focus.state, 'active');
});

test('a finished day is shown as done rather than late', () => {
  const plan = khatma('2026-12-10', 30, [1, 2, 3]);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-12');
  assert.equal(focus.day, 3);
  assert.equal(focus.state, 'done');
  assert.equal(focus.percent, 100);
  assert.equal(focus.delayDays, 0);
});

test('records logged on the focused day count toward its pages and verses', () => {
  const plan = khatma('2026-12-01', 30, [1]);
  const focus = activeWird([record('2026-12-02', 3, 1, 8)], settings({ khatma: plan }), '2026-12-03');
  assert.equal(focus.day, 2);
  assert.equal(focus.delayDays, 1);
  assert.equal(focus.done, 3);
  assert.equal(focus.percent, Math.round((3 / focus.pages) * 100));
  assert.equal(focus.pages, khatmaSchedule(plan)[1].pages);
});

test('the verses unit measures the same portion in ayat', () => {
  const plan = khatma('2026-12-01', 30, [1]);
  const focus = activeWird([], settings({ khatma: plan, quranUnit: 'verses' }), '2026-12-03');
  assert.equal(focus.unit, 'verses');
  assert.equal(focus.target, focus.verses);
  assert.equal(focus.target, khatmaPortionVerses(khatmaSchedule(plan)[1]));
  assert.equal(focus.target, khatmaPortionVerses({ fromPage: focus.fromPage!, toPage: focus.toPage! }));
});

test('a future khatma shows its first portion without delay', () => {
  const plan = khatma('2026-12-20', 30);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-12');
  assert.equal(focus.day, 1);
  assert.equal(focus.state, 'upcoming');
  assert.equal(focus.delayDays, 0);
  assert.equal(focus.percent, 0);
});

test('a complete khatma is complete, not late', () => {
  const plan = khatma('2026-12-10', 3, [1, 2, 3]);
  const focus = activeWird([], settings({ khatma: plan }), '2026-12-20');
  assert.equal(focus.state, 'complete');
  assert.equal(focus.delayDays, 0);
  assert.equal(focus.percent, 100);
});

test('the old minutes unit falls back to pages', () => {
  assert.equal(normaliseQuranUnit('minutes'), 'pages');
  assert.equal(normaliseQuranUnit('verses'), 'verses');
  assert.equal(normaliseQuranUnit(undefined), 'pages');
});

test('wirdValue measures the same day in both units', () => {
  const records = [record('2026-12-12', 2.5, 1, 4)];
  assert.equal(wirdValue(records, '2026-12-12', 'pages'), 2.5);
  assert.equal(wirdValue(records, '2026-12-12', 'verses'), 4);
  assert.equal(wirdValue(records, '2026-12-11', 'pages'), 0);
});
