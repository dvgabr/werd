import test from 'node:test';
import assert from 'node:assert/strict';

import { planAllReminders, planSalawatReminders, SALAWAT_DELAY_MIN } from '../src/lib/reminder-plan';
import { PRAYER_KEYS, scheduleFor } from '../src/lib/prayer';
import { DEFAULT_SETTINGS } from '../src/store/defaults';

const MORNING = new Date(2026, 11, 17, 4, 0, 0);

test('five salawat reminders a day, one after each prayer', () => {
  const plan = planSalawatReminders({ settings: DEFAULT_SETTINGS, lang: 'ar', from: MORNING, days: 1 });
  assert.equal(plan.length, 5);
  const sched = scheduleFor(MORNING, DEFAULT_SETTINGS);
  for (const key of PRAYER_KEYS) {
    const item = plan.find((p) => p.key === `salawat:${key}:0`);
    assert.ok(item, `missing the ${key} reminder`);
    assert.equal(item.kind, 'salawat');
    assert.equal(item.at.getTime() - sched[key].getTime(), SALAWAT_DELAY_MIN * 60000);
  }
});

test('the switch off means nothing is planned', () => {
  const off = { ...DEFAULT_SETTINGS, salawatReminders: false };
  assert.equal(planSalawatReminders({ settings: off, lang: 'ar', from: MORNING, days: 2 }).length, 0);
  const plan = planAllReminders({ settings: off, from: MORNING });
  assert.equal(plan.filter((p) => p.kind === 'salawat').length, 0);
});

test('the whole plan carries them for both prayer days, on the same times', () => {
  const quiet = { ...DEFAULT_SETTINGS, quietStart: '03:00', quietEnd: '04:00' };
  const plan = planAllReminders({ settings: quiet, from: MORNING });
  const salawat = plan.filter((p) => p.kind === 'salawat');
  assert.equal(salawat.length, 10);
  const sched = scheduleFor(MORNING, quiet);
  const fajr = salawat.find((p) => p.key === 'salawat:fajr:0');
  assert.ok(fajr);
  assert.equal(fajr.at.getTime() - sched.fajr.getTime(), SALAWAT_DELAY_MIN * 60000);
});

test('no salawat reminder is placed inside quiet hours', () => {
  const quiet = { ...DEFAULT_SETTINGS, quietStart: '20:00', quietEnd: '23:00' };
  const full = planAllReminders({ settings: quiet, from: MORNING }).filter((p) => p.kind === 'salawat');
  assert.ok(full.length > 0);
  for (const item of full) {
    const hour = item.at.getHours();
    assert.equal(hour >= 20 && hour <= 23, false, `salawat landed in quiet hours at ${item.at.toString()}`);
  }
});
