import test from 'node:test';
import assert from 'node:assert/strict';

import { RAMADAN, isRamadanOnly, isTarawihTime, sunnahForToday, tarawihWindow, RAWATIB, sunnahGroupOf, sunnahSummary } from '../src/lib/sunnah';
import { activityDue } from '../src/lib/report';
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

test('S-tarawih: the nights of Ramadan are the window, from the first night to the last', () => {
  // Umm al-Qura, 1448: Ramadan 1 is 2027-02-08, Shawwal 1 is 2027-03-09, so the
  // month is 29 days and its last day is 2027-03-08.
  const noPlace = {};
  const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min, 0, 0);

  // The evening that opens Ramadan is the first night: hidden until maghrib.
  assert.equal(isTarawihTime(at(2027, 2, 7, 17, 59), noPlace), false, 'Sha\'ban 29 daytime is not a Ramadan night');
  assert.equal(isTarawihTime(at(2027, 2, 7, 18, 1), noPlace), true, 'after maghrib on the last day of Sha\'ban');

  // Inside Ramadan every day carries a night, daytime included: the day's list
  // holds that night's Tarawih, and its record is the same day's record.
  assert.equal(isTarawihTime(at(2027, 2, 8, 10, 0), noPlace), true, 'Ramadan 1 daytime');
  assert.equal(isTarawihTime(at(2027, 2, 20, 2, 0), noPlace), true, 'the middle of Ramadan');

  // The last night is the night of Ramadan 29/30; it ends at the fajr of the
  // month's last day, and the night of Eid is not a Tarawih night.
  assert.equal(isTarawihTime(at(2027, 3, 7, 20, 0), noPlace), true, 'the night of Ramadan 29');
  assert.equal(isTarawihTime(at(2027, 3, 8, 4, 59), noPlace), true, 'still the last night before fajr');
  assert.equal(isTarawihTime(at(2027, 3, 8, 5, 1), noPlace), false, 'the last night ended at fajr');
  assert.equal(isTarawihTime(at(2027, 3, 9, 20, 0), noPlace), false, 'the night of Eid');
  assert.equal(isTarawihTime(at(2027, 4, 10, 20, 0), noPlace), false, 'Shawwal');
  assert.equal(isTarawihTime(new Date(), noPlace), false, 'today is Rajab');
});

test('S-tarawih: the boundary is the app\'s own maghrib and fajr, not a fixed hour', () => {
  // Cairo, the app's default method: maghrib is around 17:45 on 7 February, so
  // the window opens before 18:00 — a fixed 6pm cutoff would be wrong here.
  const cairo = { lat: 30.0444, lon: 31.2357, method: 'egyptian' as const, madhab: 'shafi' as const, highLat: 'none' as const };
  const window = tarawihWindow(1448, cairo);
  assert.ok(window);
  const start = window!.start;
  assert.equal(start.getDate(), 7);
  assert.equal(start.getMonth(), 1);
  assert.equal(isTarawihTime(new Date(start.getTime() - 60000), cairo), false, 'a minute before maghrib');
  assert.equal(isTarawihTime(new Date(start.getTime() + 60000), cairo), true, 'a minute after maghrib');
  const end = window!.end;
  assert.equal(end.getDate(), 8);
  assert.equal(isTarawihTime(new Date(end.getTime() - 60000), cairo), true, 'the last night');
  assert.equal(isTarawihTime(new Date(end.getTime() + 60000), cairo), false, 'after the fajr that ends it');
});

test('S-tarawih: the gate is in activityDue, so every due list inherits it', () => {
  const tarawih = activity('tarawih');
  const witr = activity('witr');
  const cfg = { hijriOffset: 0 };
  assert.equal(activityDue(tarawih, new Date(2026, 11, 16, 20, 0), 0, cfg), false, 'today, Rajab');
  assert.equal(activityDue(tarawih, new Date(2027, 1, 9, 20, 0), 0, cfg), true, 'Ramadan 2 night');
  assert.equal(activityDue(witr, new Date(2026, 11, 16, 20, 0), 0, cfg), true, 'witr is offered all year');
});

test('S-tarawih: outside its nights it is filtered out of the offered nawafil', () => {
  const acts = [{ key: 'witr' }, { key: 'qiyam' }, { key: 'tarawih' }, { key: 'rawatib_fajr' }];
  assert.deepEqual(sunnahForToday(acts, new Date(2027, 1, 8, 20, 0)).map((a) => a.key), ['witr', 'qiyam', 'tarawih', 'rawatib_fajr']);
  for (const moment of [new Date(2026, 11, 16, 20, 0), new Date(2027, 2, 9, 20, 0)]) {
    const keys = sunnahForToday(acts, moment).map((a) => a.key);
    assert.equal(keys.includes('tarawih'), false, moment.toISOString());
    assert.equal(keys.includes('witr'), true, moment.toISOString());
  }
  assert.equal(isRamadanOnly({ key: 'tarawih' }), true);
  assert.equal(isRamadanOnly({ key: 'qiyam' }), false);
  assert.equal(RAMADAN, 9);
});

test('S-tarawih: it counts with the night prayer, not as an unnamed other', () => {
  assert.equal(sunnahGroupOf({ key: 'tarawih', category: 'sunnah' }), 'qiyam');
  assert.equal(sunnahGroupOf({ key: 'witr', category: 'sunnah' }), 'witr');
});
