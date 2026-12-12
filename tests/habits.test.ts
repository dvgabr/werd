import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addDaysKey,
  checklistSteps,
  compareWeeks,
  completionPercent,
  habitCompletionRate,
  habitStreak,
  isScheduledOn,
  parseSchedule,
  periodProgress,
  scheduledDays,
  scheduleAt,
  targetAt,
} from '../src/lib/habits';
import type { Activity, DailyRecord, ScheduleHistoryEntry } from '../src/types';

function habit(patch: Partial<Activity> = {}): Activity {
  return {
    id: 'h1',
    key: null,
    category: 'habit',
    titleAr: 'عادة',
    titleEn: 'Habit',
    descAr: null,
    descEn: null,
    tracking: 'boolean',
    target: 1,
    unitAr: null,
    unitEn: null,
    frequency: 'daily',
    days: null,
    icon: null,
    sortOrder: 0,
    enabled: true,
    archived: false,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...patch,
  };
}

function rec(date: string, value: number, completed = false): DailyRecord {
  return { id: `r-${date}`, activityId: 'h1', date, value, target: 1, completed, completedAt: completed ? `${date}T10:00:00.000Z` : null, notes: null };
}

const TODAY = '2026-12-11';

test('the schedule falls back to the legacy frequency columns', () => {
  assert.deepEqual(parseSchedule(habit()), { kind: 'daily' });
  assert.deepEqual(parseSchedule(habit({ frequency: 'days', days: '1,4' })), { kind: 'weekdays', weekdays: [1, 4] });
  assert.deepEqual(parseSchedule(habit({ frequency: 'weekly', target: 3 })), { kind: 'weeklyTarget', perWeek: 3 });
  assert.deepEqual(parseSchedule(habit({ scheduleConfig: JSON.stringify({ kind: 'monthDays', monthDays: [13, 14, 15] }) })), {
    kind: 'monthDays',
    monthDays: [13, 14, 15],
  });
  // A broken config must not hide the habit.
  assert.deepEqual(parseSchedule(habit({ scheduleConfig: '{oops' })), { kind: 'daily' });
});

test('a habit is scheduled only on its own days and inside its own window', () => {
  const daily = habit();
  assert.equal(isScheduledOn(daily, '2026-12-11'), true);

  const mondays = habit({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }) });
  assert.equal(isScheduledOn(mondays, '2026-12-14'), true, 'a Monday');
  assert.equal(isScheduledOn(mondays, '2026-12-15'), false, 'a Tuesday');

  const whiteDays = habit({ scheduleConfig: JSON.stringify({ kind: 'monthDays', monthDays: [13, 14, 15] }) });
  assert.equal(isScheduledOn(whiteDays, '2026-12-13'), true);
  assert.equal(isScheduledOn(whiteDays, '2026-12-16'), false);

  const once = habit({ scheduleConfig: JSON.stringify({ kind: 'once', date: '2026-12-20' }) });
  assert.equal(isScheduledOn(once, '2026-12-20'), true);
  assert.equal(isScheduledOn(once, '2026-12-21'), false);

  assert.equal(isScheduledOn(habit({ startDate: '2026-12-10' }), '2026-12-09'), false);
  assert.equal(isScheduledOn(habit({ endDate: '2026-12-10' }), '2026-12-11'), false);
  assert.equal(isScheduledOn(habit({ paused: true }), '2026-12-11'), false, 'a paused habit is not expected');
  assert.equal(isScheduledOn(habit({ archived: true }), '2026-12-11'), false);
});

test('scheduled days list respects the schedule inside a range', () => {
  const mondays = habit({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }) });
  assert.deepEqual(scheduledDays(mondays, '2026-12-07', '2026-12-21'), ['2026-12-07', '2026-12-14', '2026-12-21']);
  assert.equal(scheduledDays(habit(), '2026-12-01', '2026-12-11').length, 11);
});

test('completion follows the tracking type', () => {
  assert.equal(completionPercent(habit(), rec(TODAY, 1, true)), 100);
  assert.equal(completionPercent(habit(), rec(TODAY, 0)), 0);
  assert.equal(completionPercent(habit({ tracking: 'counter', target: 100 }), rec(TODAY, 50)), 50);
  assert.equal(completionPercent(habit({ tracking: 'counter', target: 100 }), rec(TODAY, 150)), 100, 'capped at 100');
  assert.equal(completionPercent(habit({ tracking: 'duration', target: 20 }), rec(TODAY, 5)), 25);
  assert.equal(completionPercent(habit({ tracking: 'percent', target: 100 }), rec(TODAY, 30)), 30);
  const checklist = habit({ tracking: 'checklist', checklist: JSON.stringify(['a', 'b', 'c']) });
  assert.deepEqual(checklistSteps(checklist), ['a', 'b', 'c']);
  assert.equal(completionPercent(checklist, rec(TODAY, 2)), 67);
  assert.equal(completionPercent(habit(), null), 0);
});

test('unscheduled days never break a streak, and today is a grace day', () => {
  const mondays = habit({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }) });
  // Mondays: 2026-11-30, 12-07, 12-14 (future). Today is 2026-12-11 (Friday).
  const records = { '2026-11-30': rec('2026-11-30', 1, true), '2026-12-07': rec('2026-12-07', 1, true) };
  const streak = habitStreak({ activity: mondays, records, todayKey: TODAY, fromKey: '2026-11-01' });
  assert.equal(streak.current, 2);
  assert.equal(streak.longest, 2);

  const daily = habit();
  const withGap = { '2026-12-09': rec('2026-12-09', 1, true), '2026-12-10': rec('2026-12-10', 1, true) };
  const grace = habitStreak({ activity: daily, records: withGap, todayKey: TODAY, fromKey: '2026-12-01' });
  assert.equal(grace.current, 2, 'an empty today does not break the run yet');
  assert.equal(grace.missing, 8, 'today is still open, so it is not a miss');
});

test('missing records and explicit incomplete records are reported separately', () => {
  const daily = habit();
  const records = { '2026-12-09': rec('2026-12-09', 1, true), '2026-12-10': rec('2026-12-10', 0, false) };
  const streak = habitStreak({ activity: daily, records, todayKey: TODAY, fromKey: '2026-12-09' });
  assert.equal(streak.current, 0);
  assert.equal(streak.incomplete, 1);
  assert.equal(streak.missing, 0, 'today is still open, so it is not counted as missing');
});

test('a paused habit produces no occurrences and cannot break a run', () => {
  const paused = habit({ paused: true });
  const records = { '2026-12-09': rec('2026-12-09', 1, true), '2026-12-10': rec('2026-12-10', 1, true) };
  const streak = habitStreak({ activity: paused, records, todayKey: TODAY, fromKey: '2026-12-01' });
  assert.equal(streak.current, 0);
  assert.equal(streak.missing, 0);
});

test('schedule history keeps old days interpreted by the schedule of their time', () => {
  const activity = habit({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }), target: 1 });
  const history: ScheduleHistoryEntry[] = [
    { id: 's1', activityId: 'h1', scheduleConfig: JSON.stringify({ kind: 'daily' }), targetValue: 1, targetPeriod: 'day', effectiveFrom: '2026-12-01', effectiveUntil: '2026-12-08' },
    { id: 's2', activityId: 'h1', scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }), targetValue: 2, targetPeriod: 'day', effectiveFrom: '2026-12-09', effectiveUntil: null },
  ];
  assert.deepEqual(scheduleAt(history, activity, '2026-12-05'), { kind: 'daily' });
  assert.deepEqual(scheduleAt(history, activity, '2026-12-10'), { kind: 'weekdays', weekdays: [1] });
  assert.equal(targetAt(history, activity, '2026-12-05'), 1, 'an old day keeps its old target');
  assert.equal(targetAt(history, activity, '2026-12-10'), 2);
  // The old daily schedule means 5 December was scheduled even though today's schedule is Mondays only.
  assert.equal(isScheduledOn(activity, '2026-12-05', scheduleAt(history, activity, '2026-12-05')), true);
});

test('completion rate counts scheduled days only', () => {
  const mondays = habit({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }) });
  const records = { '2026-12-07': rec('2026-12-07', 1, true) };
  const rate = habitCompletionRate({ activity: mondays, records, fromKey: '2026-12-01', toKey: TODAY });
  assert.equal(rate.scheduled, 1, 'only one Monday falls inside 1–11 December');
  assert.equal(rate.completed, 1);
  assert.equal(rate.percent, 100);
});

test('period progress counts completed occurrences against a weekly target', () => {
  const counter = habit({ tracking: 'counter', target: 100, targetPeriod: 'week' });
  const records = { '2026-12-09': rec('2026-12-09', 100, true), '2026-12-10': rec('2026-12-10', 100, true), '2026-12-11': rec('2026-12-11', 40) };
  const progress = periodProgress({ activity: counter, records, keys: ['2026-12-09', '2026-12-10', '2026-12-11'], target: 3 });
  assert.deepEqual(progress, { done: 2, target: 3, percent: 67 });
});

test('a habit created today has no missing days before it existed', () => {
  const createdToday = habit({ createdAt: `${TODAY}T08:00:00.000Z` });
  const streak = habitStreak({ activity: createdToday, records: {}, todayKey: TODAY, fromKey: '2026-09-01' });
  assert.equal(streak.missing, 0, 'nothing was expected before the habit was created');
  assert.equal(streak.current, 0);

  const tomorrow = addDaysKey(TODAY, 1);
  assert.equal(isScheduledOn(createdToday, tomorrow), true, 'it is scheduled from its creation day onwards');
});

test('day keys walk backwards and forwards without drifting', () => {
  assert.equal(addDaysKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysKey('2026-03-01', -1), '2026-02-28');
});

test('week comparison counts each window with the schedule of its own days', () => {
  const daily = habit();
  const records: Record<string, DailyRecord | undefined> = {};
  // Last week (2026-11-28 .. 2026-12-04): two completed days.
  for (const d of ['2026-11-28', '2026-11-29']) records[d] = rec(d, 1, true);
  // This week (2026-12-05 .. 2026-12-11): four completed days.
  for (const d of ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']) records[d] = rec(d, 1, true);

  const cmp = compareWeeks({ activity: daily, records, todayKey: TODAY });
  assert.equal(cmp.thisWeek.scheduled, 7);
  assert.equal(cmp.thisWeek.completed, 4);
  assert.equal(cmp.lastWeek.completed, 2);
  assert.equal(cmp.delta, cmp.thisWeek.percent - cmp.lastWeek.percent);
  assert.ok(cmp.delta > 0, 'this week is better');

  // A habit created yesterday has no scheduled days in the previous week.
  const fresh = habit({ createdAt: '2026-12-10T00:00:00.000Z' });
  const freshCmp = compareWeeks({ activity: fresh, records: {}, todayKey: TODAY });
  assert.equal(freshCmp.lastWeek.scheduled, 0);
  assert.equal(freshCmp.lastWeek.percent, 0);
});
