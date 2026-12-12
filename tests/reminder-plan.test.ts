import test from 'node:test';
import assert from 'node:assert/strict';

import { planFastingReminders, planHabitReminders, planRoutineReminders } from '../src/lib/reminder-plan';
import type { Activity, Routine } from '../src/types';

function activity(id: string, patch: Partial<Activity> = {}): Activity {
  return {
    id,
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

function routine(patch: Partial<Routine> = {}): Routine {
  return {
    id: 'r1',
    nameAr: 'روتين',
    nameEn: 'Routine',
    descAr: null,
    descEn: null,
    icon: null,
    preferredTime: null,
    reminderTime: '06:30',
    activeDays: null,
    enabled: true,
    sortOrder: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...patch,
  };
}

const FROM = new Date('2026-12-11T12:00:00');

test('habit reminders are planned only for enabled, non archived habits with a time', () => {
  const plan = planHabitReminders({
    activities: [activity('a1'), activity('a2', { archived: true }), activity('a3', { enabled: false })],
    reminderTimes: { a1: '07:00', a2: '07:00', a3: '07:00' },
    lang: 'ar',
    from: FROM,
    days: 2,
  });
  assert.equal(plan.length, 1, 'today 07:00 already passed at noon, so only tomorrow is planned');
  assert.equal(plan[0].kind, 'habit');
  assert.ok(plan.every((r) => r.at.getTime() > FROM.getTime()));
});

test('routine reminders follow the routine active days', () => {
  const plan = planRoutineReminders({ routines: [routine({ activeDays: '1' })], lang: 'ar', from: FROM, days: 14 });
  // Mondays in the next two weeks: 14 Dec and 21 Dec (11 Dec is Friday).
  assert.equal(plan.length, 2);
  assert.ok(plan.every((r) => r.at.getDay() === 1));
});

test('a routine with no reminder time plans nothing', () => {
  assert.equal(planRoutineReminders({ routines: [routine({ reminderTime: null })], lang: 'ar', from: FROM }).length, 0);
  assert.equal(planRoutineReminders({ routines: [routine({ enabled: false })], lang: 'ar', from: FROM }).length, 0);
});

test('fasting reminders are the evening before a recommended day and never claim confirmation', () => {
  const plan = planFastingReminders({
    settings: { hijriOffset: 0, fastingReminder: true, quietStart: '22:00', quietEnd: '05:00' },
    lang: 'ar',
    from: FROM,
    days: 7,
  });
  assert.ok(plan.length > 0);
  for (const reminder of plan) {
    assert.equal(reminder.kind, 'fasting');
    assert.equal(reminder.at.getHours(), 20);
    assert.ok(reminder.body.includes('محسوب'), 'the body says the calendar is calculated');
  }
  assert.equal(
    planFastingReminders({ settings: { hijriOffset: 0, fastingReminder: false, quietStart: '22:00', quietEnd: '05:00' }, lang: 'ar', from: FROM }).length,
    0,
  );
});
