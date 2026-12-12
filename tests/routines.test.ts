import test from 'node:test';
import assert from 'node:assert/strict';

import { routineActiveDays, routineHistoryRate, routineProgress, routineRunsOn } from '../src/lib/routines';
import type { Activity, DailyRecord, RoutineRecord, RoutineStep } from '../src/types';

function activity(id: string, patch: Partial<Activity> = {}): Activity {
  return {
    id,
    key: null,
    category: 'habit',
    titleAr: id,
    titleEn: id,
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

function record(activityId: string, date: string, completed: boolean): DailyRecord {
  return { id: `${activityId}-${date}`, activityId, date, value: completed ? 1 : 0, target: 1, completed, completedAt: completed ? `${date}T09:00:00.000Z` : null, notes: null };
}

const steps: RoutineStep[] = [
  { id: 's1', routineId: 'r1', activityId: 'a1', sortOrder: 0 },
  { id: 's2', routineId: 'r1', activityId: 'a2', sortOrder: 1 },
  { id: 's3', routineId: 'r1', activityId: 'a3', sortOrder: 2 },
];
const activities = [activity('a1'), activity('a2'), activity('a3')];

test('routine active days are parsed and empty means every day', () => {
  assert.deepEqual(routineActiveDays({ activeDays: '1,3' }), [1, 3]);
  assert.equal(routineActiveDays({ activeDays: null }), null);
  assert.equal(routineRunsOn({ activeDays: null, enabled: true }, '2026-12-11'), true);
  assert.equal(routineRunsOn({ activeDays: '1', enabled: true }, '2026-12-14'), true, 'a Monday');
  assert.equal(routineRunsOn({ activeDays: '1', enabled: true }, '2026-12-15'), false);
  assert.equal(routineRunsOn({ activeDays: null, enabled: false }, '2026-12-11'), false);
});

test('routine progress reads the steps own records and points at the next step', () => {
  const records = { a1: record('a1', '2026-12-11', true), a2: record('a2', '2026-12-11', false) };
  const progress = routineProgress({ steps, activities, records });
  assert.equal(progress.total, 3);
  assert.equal(progress.done, 1);
  assert.equal(progress.percent, 33);
  assert.equal(progress.status, 'partial');
  assert.equal(progress.nextStep?.activityId, 'a2');

  const all = routineProgress({
    steps,
    activities,
    records: { a1: record('a1', '2026-12-11', true), a2: record('a2', '2026-12-11', true), a3: record('a3', '2026-12-11', true) },
  });
  assert.equal(all.status, 'completed');
  assert.equal(all.percent, 100);
  assert.equal(all.nextStep, null);

  const none = routineProgress({ steps, activities, records: {} });
  assert.equal(none.status, 'open');
  assert.equal(none.done, 0);
  assert.equal(none.nextStep?.activityId, 'a1');
});

test('a step whose activity was removed is not counted as a missing step', () => {
  const progress = routineProgress({ steps, activities: [activity('a1')], records: { a1: record('a1', '2026-12-11', true) } });
  assert.equal(progress.total, 1);
  assert.equal(progress.done, 1);
  assert.equal(progress.percent, 100);
});

test('routine history counts only the days the routine runs', () => {
  const records: RoutineRecord[] = [
    { id: 'x1', routineId: 'r1', date: '2026-12-07', status: 'completed', notes: null, completedAt: '2026-12-07T20:00:00.000Z' },
    { id: 'x2', routineId: 'r1', date: '2026-12-09', status: 'completed', notes: null, completedAt: '2026-12-09T20:00:00.000Z' },
  ];
  const weekdayOfKey = (key: string) => new Date(`${key}T12:00:00`).getDay();
  const rate = routineHistoryRate({ routine: { activeDays: '1', enabled: true }, records, fromKey: '2026-12-07', toKey: '2026-12-14', weekdayOfKey });
  assert.equal(rate.runs, 2, 'two Mondays in the range');
  assert.equal(rate.completed, 1, 'only the 7th was a completed run');
  assert.equal(rate.percent, 50);
});
