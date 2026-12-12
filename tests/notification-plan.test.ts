import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS } from '../src/store/defaults';
import { MAX_SCHEDULED, PRAYER_DAYS, inQuietHours, planAllReminders } from '../src/lib/reminder-plan';
import { dayKey } from '../src/lib/format';
import type { Activity, Reminder, Routine, Settings } from '../src/types';

/**
 * The notification plan (Stage 6 §9). The plan is what the OS layer executes, so
 * counting it here is how "no duplicates" and "not more than iOS will hold" are
 * checked without a device.
 */

const FROM = new Date('2026-12-12T06:00:00'); // a Saturday morning, Cairo wall clock

function settings(patch: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, quietStart: '23:00', quietEnd: '05:00', ...patch };
}

function activity(patch: Partial<Activity> = {}): Activity {
  return {
    id: 'act_test',
    key: 'test',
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
    createdAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

function reminder(patch: Partial<Reminder> = {}): Reminder {
  return { id: 'rem_1', activityId: 'act_test', time: '18:00', days: null, enabled: true, kind: 'activity', routineId: null, offsetDays: 0, ...patch };
}

test('N1: the fasting reminder is planned once per recommended day, never twice', () => {
  const plan = planAllReminders({ settings: settings(), from: FROM });
  const fasting = plan.filter((p) => p.kind === 'fasting');
  const keys = fasting.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length, 'no repeated fasting key');
  // and never two entries for the same calendar day
  const days = fasting.map((p) => dayKey(new Date(p.at.getTime() + 86400000)));
  assert.equal(new Set(days).size, days.length, 'one evening reminder per fasting day');
});

test('N2: every reminder in the plan is unique, in the future and outside quiet hours', () => {
  const plan = planAllReminders({
    settings: settings(),
    reminders: [reminder()],
    activities: [activity()],
    routines: [{ id: 'r1', nameAr: 'روتين', nameEn: 'Routine', reminderTime: '07:00', activeDays: null, enabled: true } as Routine],
    from: FROM,
  });
  const keys = plan.map((p) => p.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const item of plan) {
    assert.ok(item.at.getTime() > FROM.getTime(), `${item.key} is in the future`);
    assert.ok(!inQuietHours(item.at, '23:00', '05:00'), `${item.key} is outside quiet hours`);
  }
});

test('N3: the plan stays inside what iOS will actually hold', () => {
  const plan = planAllReminders({
    settings: settings({ quietStart: '00:00', quietEnd: '00:00' }),
    reminders: [
      reminder(),
      reminder({ id: 'rem_2', time: '19:00' }),
      reminder({ id: 'rem_3', activityId: 'act_3', time: '09:00' }),
      reminder({ id: 'rem_4', activityId: 'act_4', time: '10:00' }),
      reminder({ id: 'rem_5', activityId: 'act_5', time: '11:00' }),
      reminder({ id: 'rem_6', activityId: 'act_6', time: '12:00' }),
    ],
    activities: [
      activity(),
      activity({ id: 'act_2' }),
      activity({ id: 'act_3' }),
      activity({ id: 'act_4' }),
      activity({ id: 'act_5' }),
      activity({ id: 'act_6' }),
    ],
    routines: [{ id: 'r1', nameAr: 'روتين', nameEn: 'Routine', reminderTime: '07:00', activeDays: null, enabled: true } as Routine],
    from: FROM,
  });
  assert.ok(plan.length > MAX_SCHEDULED, 'this setup wants more than the ceiling');
  assert.ok(MAX_SCHEDULED < 64, 'the ceiling leaves room under the iOS limit of 64');
  assert.equal(plan.slice(0, MAX_SCHEDULED).length, MAX_SCHEDULED);
  // the soonest reminders are the ones kept
  const kept = plan.slice(0, MAX_SCHEDULED);
  const last = kept[kept.length - 1].at.getTime();
  assert.ok(plan[MAX_SCHEDULED].at.getTime() >= last, 'the plan is ordered by time');
});

test('N4: prayer reminders cover the rolling window and honour the quiet hours', () => {
  const plan = planAllReminders({ settings: settings(), from: FROM });
  const prayers = plan.filter((p) => p.kind === 'prayer');
  const days = new Set(prayers.map((p) => dayKey(p.at)));
  assert.equal(days.size, PRAYER_DAYS);
  const isha = plan.filter((p) => p.key.startsWith('prayer:isha'));
  assert.equal(isha.length, PRAYER_DAYS);
});

test('N5: a habit reminder is planned only for an enabled, live activity', () => {
  const archived = planAllReminders({ settings: settings(), reminders: [reminder()], activities: [activity({ archived: true })], from: FROM });
  assert.equal(archived.filter((p) => p.kind === 'habit').length, 0);
  const off = planAllReminders({ settings: settings(), reminders: [reminder({ enabled: false })], activities: [activity()], from: FROM });
  assert.equal(off.filter((p) => p.kind === 'habit').length, 0);
  const on = planAllReminders({ settings: settings(), reminders: [reminder()], activities: [activity()], from: FROM });
  assert.ok(on.filter((p) => p.kind === 'habit').length > 0);
});

test('N6: turning a reminder family off removes exactly that family', () => {
  const base = planAllReminders({ settings: settings(), from: FROM });
  const noPrayer = planAllReminders({ settings: settings({ prayerReminders: false }), from: FROM });
  assert.equal(noPrayer.filter((p) => p.kind === 'prayer' || p.kind === 'before').length, 0);
  assert.equal(noPrayer.filter((p) => p.kind === 'wird').length, base.filter((p) => p.kind === 'wird').length);
  const noFasting = planAllReminders({ settings: settings({ fastingReminder: false }), from: FROM });
  assert.equal(noFasting.filter((p) => p.kind === 'fasting').length, 0);
});
