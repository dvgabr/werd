import test from 'node:test';
import assert from 'node:assert/strict';

import { RAMADAN, isRamadanOnly, sunnahForMonth, RAWATIB, sunnahGroupOf, sunnahSummary } from '../src/lib/sunnah';
import type { Activity, DailyRecord } from '../src/types';

function activity(key: string, category: Activity['category'] = 'sunnah'): Activity {
  return {
    id: `act_${key}`,
    key,
    category,
    titleAr: key,
    titleEn: key,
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
  };
}

function record(activityId: string, date: string): DailyRecord {
  return { id: `${activityId}-${date}`, activityId, date, value: 1, target: 1, completed: true, completedAt: `${date}T06:00:00.000Z`, notes: null };
}

test('the rawatib table carries the five positions with their rakat counts', () => {
  assert.equal(RAWATIB.length, 5);
  assert.equal(RAWATIB[0].rakat, 2);
  assert.equal(RAWATIB.find((r) => r.id === 'dhuhr_before')?.rakat, 4);
  assert.equal(RAWATIB.find((r) => r.id === 'isha_after')?.rakat, 2);
});

test('sunnah activities are grouped by their key and nothing else is a sunnah', () => {
  assert.equal(sunnahGroupOf(activity('rawatib')), 'rawatib');
  assert.equal(sunnahGroupOf(activity('witr')), 'witr');
  assert.equal(sunnahGroupOf(activity('duha')), 'duha');
  assert.equal(sunnahGroupOf(activity('qiyam')), 'qiyam');
  assert.equal(sunnahGroupOf(activity('custom_sunnah')), 'other');
  assert.equal(sunnahGroupOf(activity('rawatib', 'habit')), 'other', 'a habit is not a voluntary prayer');
});

test('voluntary prayer statistics never read obligatory prayer records', () => {
  const activities = [activity('rawatib'), activity('witr'), activity('duha')];
  const records: DailyRecord[] = [record('act_rawatib', '2026-12-11'), record('act_witr', '2026-12-11')];
  const summary = sunnahSummary({ activities, records, keys: ['2026-12-10', '2026-12-11'] });
  assert.equal(summary.total, 2);
  assert.equal(summary.days, 1);
  assert.equal(summary.consistency, 50);
  const rawatib = summary.byGroup.find((b) => b.group === 'rawatib');
  assert.equal(rawatib?.done, 1);
  assert.equal(rawatib?.scheduled, 2, 'two days in the range');
  const duha = summary.byGroup.find((b) => b.group === 'duha');
  assert.equal(duha?.done, 0);
});

test('an archived sunnah activity stops counting', () => {
  const archived = { ...activity('witr'), archived: true };
  const summary = sunnahSummary({ activities: [archived], records: [record('act_witr', '2026-12-11')], keys: ['2026-12-11'] });
  assert.equal(summary.total, 0);
  assert.equal(summary.byGroup.every((b) => b.scheduled === 0), true);
});

test('S-tarawih: the night prayer of Ramadan is offered only in Ramadan', () => {
  const acts = [
    { key: 'witr' },
    { key: 'qiyam' },
    { key: 'tarawih' },
    { key: 'rawatib_fajr' },
  ];
  // In Ramadan it is there, next to the rest.
  assert.deepEqual(sunnahForMonth(acts, RAMADAN).map((a) => a.key), ['witr', 'qiyam', 'tarawih', 'rawatib_fajr']);
  // Outside Ramadan the other nawafil stay and tarawih is not offered.
  for (const month of [1, 7, 8, 10, 12]) {
    const keys = sunnahForMonth(acts, month).map((a) => a.key);
    assert.equal(keys.includes('tarawih'), false, `month ${month}`);
    assert.equal(keys.includes('witr'), true, `month ${month} keeps witr`);
  }
  assert.equal(isRamadanOnly({ key: 'tarawih' }), true);
  assert.equal(isRamadanOnly({ key: 'qiyam' }), false);
});

test('S-tarawih: it counts with the night prayer, not as an unnamed other', () => {
  assert.equal(sunnahGroupOf({ key: 'tarawih', category: 'sunnah' }), 'qiyam');
  assert.equal(sunnahGroupOf({ key: 'witr', category: 'sunnah' }), 'witr');
});
