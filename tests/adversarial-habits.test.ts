import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { completionPercent, habitCompletionRate, habitStreak, isScheduledOn, parseSchedule, scheduleAt, targetAt } from '../src/lib/habits';
import { dayKey } from '../src/lib/format';
import type { Activity, DailyRecord, ScheduleHistoryEntry } from '../src/types';

/**
 * Adversarial streak and history tests. Every scenario runs against a real
 * SQLite database built from the app's own migrations: the records the engine
 * reads are rows that were written and read back with SQL, not objects built in
 * the test to make the answer come out right.
 */

function db(): DatabaseSync {
  const database = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) for (const sql of migration.statements) database.exec(sql);
  return database;
}

function insertActivity(database: DatabaseSync, a: Activity): void {
  database
    .prepare(
      `INSERT INTO activities (id, key, category, title_ar, title_en, tracking, target, frequency, days, sort_order, enabled, archived, created_at,
        schedule_config, start_date, end_date, paused, target_period, verification)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      a.id,
      a.key,
      a.category,
      a.titleAr,
      a.titleEn,
      a.tracking,
      a.target,
      a.frequency,
      a.days,
      a.sortOrder,
      a.enabled ? 1 : 0,
      a.archived ? 1 : 0,
      a.createdAt,
      a.scheduleConfig ?? null,
      a.startDate ?? null,
      a.endDate ?? null,
      a.paused ? 1 : 0,
      a.targetPeriod ?? 'day',
      a.verification ?? 'personal',
    );
}

function recordDay(database: DatabaseSync, activityId: string, date: string, value: number, target: number, completed: boolean): void {
  database
    .prepare(
      'INSERT INTO daily_records (id, activity_id, date, value, target, completed, completed_at, notes) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(activity_id, date) DO UPDATE SET value = excluded.value, completed = excluded.completed',
    )
    .run(`${activityId}-${date}`, activityId, date, value, target, completed ? 1 : 0, completed ? `${date}T20:00:00.000Z` : null, null);
}

function scheduleChange(database: DatabaseSync, activityId: string, config: string | null, target: number, from: string): void {
  database
    .prepare('UPDATE habit_schedule_history SET effective_until = ? WHERE activity_id = ? AND effective_until IS NULL AND effective_from < ?')
    .run(from, activityId, from);
  database
    .prepare(
      'INSERT INTO habit_schedule_history (id, activity_id, schedule_config, target_value, target_period, effective_from, effective_until) VALUES (?,?,?,?,?,?,?)',
    )
    .run(`h-${activityId}-${from}`, activityId, config, target, 'day', from, null);
}

/** Reads records back exactly the way the screens do: keyed by day. */
function loadRecords(database: DatabaseSync, activityId: string): Record<string, DailyRecord | undefined> {
  const rows = database
    .prepare('SELECT * FROM daily_records WHERE activity_id = ? ORDER BY date ASC')
    .all(activityId) as { id: string; activity_id: string; date: string; value: number; target: number; completed: number; completed_at: string | null; notes: string | null }[];
  const map: Record<string, DailyRecord | undefined> = {};
  for (const r of rows) {
    map[String(r.date)] = {
      id: String(r.id),
      activityId: String(r.activity_id),
      date: String(r.date),
      value: Number(r.value),
      target: Number(r.target),
      completed: Number(r.completed) === 1,
      completedAt: r.completed_at == null ? null : String(r.completed_at),
      notes: r.notes == null ? null : String(r.notes),
    };
  }
  return map;
}

function loadHistory(database: DatabaseSync, activityId: string): ScheduleHistoryEntry[] {
  const rows = database
    .prepare('SELECT * FROM habit_schedule_history WHERE activity_id = ? ORDER BY effective_from ASC')
    .all(activityId) as { id: string; activity_id: string; schedule_config: string | null; target_value: number; target_period: string; effective_from: string; effective_until: string | null }[];
  return rows.map((r) => ({
    id: String(r.id),
    activityId: String(r.activity_id),
    scheduleConfig: r.schedule_config == null ? null : String(r.schedule_config),
    targetValue: Number(r.target_value),
    targetPeriod: String(r.target_period) as ScheduleHistoryEntry['targetPeriod'],
    effectiveFrom: String(r.effective_from),
    effectiveUntil: r.effective_until == null ? null : String(r.effective_until),
  }));
}

function activity(patch: Partial<Activity> = {}): Activity {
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

const TODAY = '2026-12-11';

test('S1: daily week → weekdays → daily again keeps every past day interpreted as it was', () => {
  const database = db();
  const habit = activity({ scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }) });
  insertActivity(database, habit);
  // Week of daily habit, 1–7 December, all done.
  for (let d = 1; d <= 7; d += 1) recordDay(database, 'h1', `2026-12-0${d}`, 1, 1, true);
  // Then a schedule change on 8 December to Mondays only, then back to daily on 15 December.
  scheduleChange(database, 'h1', JSON.stringify({ kind: 'daily' }), 1, '2026-12-01');
  scheduleChange(database, 'h1', JSON.stringify({ kind: 'weekdays', weekdays: [1] }), 1, '2026-12-08');
  scheduleChange(database, 'h1', JSON.stringify({ kind: 'daily' }), 1, '2026-12-15');

  const history = loadHistory(database, 'h1');
  const records = loadRecords(database, 'h1');

  // Before 8 December the habit was daily, so all seven days count.
  const firstWeek = habitCompletionRate({ activity: habit, records, fromKey: '2026-12-01', toKey: '2026-12-07', history });
  assert.equal(firstWeek.scheduled, 7, 'the first week stays daily even though the current schedule is Mondays');
  assert.equal(firstWeek.completed, 7);
  assert.equal(firstWeek.percent, 100);

  // 8–14 December is Mondays only: exactly one scheduled day.
  const secondWeek = habitCompletionRate({ activity: habit, records, fromKey: '2026-12-08', toKey: '2026-12-14', history });
  assert.equal(secondWeek.scheduled, 1, 'only Monday the 14th is scheduled in that window');
  assert.equal(secondWeek.completed, 0);

  // From 15 December the habit is daily again.
  assert.equal(isScheduledOn(habit, '2026-12-16', scheduleAt(history, habit, '2026-12-16')), true);
});

test('S2: a month-long pause neither creates missing days nor breaks the streak', () => {
  const database = db();
  const habit = activity();
  insertActivity(database, habit);
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) recordDay(database, 'h1', d, 1, 1, true);
  database.prepare('UPDATE activities SET paused = 1 WHERE id = ?').run('h1');
  const paused = { ...habit, paused: true };
  const records = loadRecords(database, 'h1');

  const duringPause = habitCompletionRate({ activity: paused, records, fromKey: '2026-12-04', toKey: '2026-12-20' });
  assert.equal(duringPause.scheduled, 0, 'a paused habit is not expected on any day');
  assert.equal(duringPause.percent, 0);

  const streak = habitStreak({ activity: paused, records, todayKey: '2026-12-20', fromKey: '2026-12-01' });
  assert.equal(streak.missing, 0, 'pausing never counts as missing');
  assert.equal(streak.current, 0, 'with no scheduled days there is no live streak to claim');

  // After resuming, the earlier three days are still in the longest run.
  database.prepare('UPDATE activities SET paused = 0 WHERE id = ?').run('h1');
  for (const d of ['2026-12-21', '2026-12-22']) recordDay(database, 'h1', d, 1, 1, true);
  const resumed = habitStreak({ activity: habit, records: loadRecords(database, 'h1'), todayKey: '2026-12-22', fromKey: '2026-12-01' });
  assert.equal(resumed.longest, 3, 'the pre-pause run is still the longest');
  assert.equal(resumed.current, 2, 'the streak restarts after the pause, it does not inherit the gap');
});

test('S3: an archived habit keeps its records for history and disappears from today', () => {
  const database = db();
  const habit = activity();
  insertActivity(database, habit);
  for (const d of ['2026-12-01', '2026-12-02']) recordDay(database, 'h1', d, 1, 1, true);
  database.prepare('UPDATE activities SET archived = 1, enabled = 0 WHERE id = ?').run('h1');
  const archived = { ...habit, archived: true, enabled: false };
  const records = loadRecords(database, 'h1');

  assert.equal(isScheduledOn(archived, TODAY), false, 'an archived habit is not scheduled today');
  const history = habitCompletionRate({ activity: archived, records, fromKey: '2026-12-01', toKey: '2026-12-02' });
  assert.equal(history.completed, 2, 'its completed days are still readable from history');
  const rows = database.prepare('SELECT count(*) AS n FROM daily_records WHERE activity_id = ?').get('h1') as { n: number };
  assert.equal(rows.n, 2, 'archiving deletes nothing');
});

test('S4: a missing day and an explicitly incomplete day are different numbers', () => {
  const database = db();
  const habit = activity();
  insertActivity(database, habit);
  recordDay(database, 'h1', '2026-12-08', 1, 1, true);
  recordDay(database, 'h1', '2026-12-09', 0, 1, false); // written and not completed
  // 2026-12-10 has no row at all
  const records = loadRecords(database, 'h1');
  const streak = habitStreak({ activity: habit, records, todayKey: TODAY, fromKey: '2026-12-08' });
  assert.equal(streak.incomplete, 1, 'the explicit non-completion is counted as incomplete');
  // Today is still open, so only the 10th is a real miss.
  assert.equal(streak.missing, 1, 'only the 10th is a missing day; today is still open');
  assert.equal(streak.current, 0);
  const withTodayMissed = habitStreak({ activity: habit, records, todayKey: '2026-12-11', fromKey: '2026-12-08', includeToday: true });
  assert.equal(withTodayMissed.missing, 2, 'a closed day with no record is a miss');
});

test('S5: a counter at 60 of 100 is 60% and does not complete the day', () => {
  const database = db();
  const habit = activity({ tracking: 'counter', target: 100 });
  insertActivity(database, habit);
  recordDay(database, 'h1', TODAY, 60, 100, false);
  const records = loadRecords(database, 'h1');
  const record = records[TODAY];
  assert.equal(completionPercent(habit, record), 60);
  const rate = habitCompletionRate({ activity: habit, records, fromKey: TODAY, toKey: TODAY });
  assert.equal(rate.completed, 0, 'a partial day is not a completed day');
  assert.equal(rate.averagePercent, 60, 'the average keeps the partial progress');
  const streak = habitStreak({ activity: habit, records, todayKey: TODAY, fromKey: TODAY });
  assert.equal(streak.current, 0);
});

test('S6: a weekly target of three counts weeks, not days', () => {
  const database = db();
  const habit = activity({ targetPeriod: 'week', scheduleConfig: JSON.stringify({ kind: 'weeklyTarget', perWeek: 3 }), target: 3 });
  insertActivity(database, habit);
  // Two completed days this week (7–13 December).
  recordDay(database, 'h1', '2026-12-07', 1, 1, true);
  recordDay(database, 'h1', '2026-12-09', 1, 1, true);
  const records = loadRecords(database, 'h1');
  const rate = habitCompletionRate({ activity: habit, records, fromKey: '2026-12-07', toKey: '2026-12-13' });
  assert.equal(rate.completed, 2);
  assert.equal(rate.percent, 29, 'two of the seven days are done; the weekly target is three occurrences');
  const streak = habitStreak({ activity: habit, records, todayKey: TODAY, fromKey: '2026-12-07' });
  // The week in progress is short of its three days: it neither counts nor breaks.
  assert.equal(streak.current, 0, 'a week in progress is not a broken streak and not a day streak');
  assert.equal(streak.longest, 0);

  // Last week (30 November – 6 December) reached three days: that is one week streak.
  recordDay(database, 'h1', '2026-11-30', 1, 1, true);
  recordDay(database, 'h1', '2026-12-02', 1, 1, true);
  recordDay(database, 'h1', '2026-12-05', 1, 1, true);
  const weekly = loadRecords(database, 'h1');
  const counted = habitStreak({ activity: habit, records: weekly, todayKey: TODAY, fromKey: '2026-11-30' });
  assert.equal(counted.current, 1, 'the streak is counted in weeks, not days');
  assert.equal(counted.longest, 1);
});

test('S7: a one-time habit whose date passed stays a single miss, not an endless one', () => {
  const database = db();
  const habit = activity({ scheduleConfig: JSON.stringify({ kind: 'once', date: '2026-12-05' }) });
  insertActivity(database, habit);
  const records = loadRecords(database, 'h1');
  assert.equal(isScheduledOn(habit, '2026-12-05'), true);
  assert.equal(isScheduledOn(habit, '2026-12-06'), false, 'it is not expected the day after');
  assert.equal(isScheduledOn(habit, TODAY), false);
  const streak = habitStreak({ activity: habit, records, todayKey: TODAY, fromKey: '2026-12-01' });
  assert.equal(streak.missing, 1, 'one missed occurrence, counted once');
  const rate = habitCompletionRate({ activity: habit, records, fromKey: '2026-12-01', toKey: TODAY });
  assert.equal(rate.scheduled, 1);
  assert.equal(rate.percent, 0);
});

test('S8: a habit that starts in the future is not missing before it starts', () => {
  const database = db();
  const habit = activity({ startDate: '2026-12-20' });
  insertActivity(database, habit);
  const records = loadRecords(database, 'h1');
  assert.equal(isScheduledOn(habit, '2026-12-19'), false);
  assert.equal(isScheduledOn(habit, '2026-12-20'), true);
  const streak = habitStreak({ activity: habit, records, todayKey: TODAY, fromKey: '2026-11-01' });
  assert.equal(streak.missing, 0, 'nothing was expected before the start date');
});

test('S9: raising the target from 1 to 3 leaves old days measured by their old target', () => {
  const database = db();
  const habit = activity({ tracking: 'counter', target: 3 });
  insertActivity(database, habit);
  scheduleChange(database, 'h1', null, 1, '2026-12-01');
  scheduleChange(database, 'h1', null, 3, '2026-12-08');
  recordDay(database, 'h1', '2026-12-05', 1, 1, true);
  recordDay(database, 'h1', '2026-12-09', 1, 3, false);
  const records = loadRecords(database, 'h1');
  const history = loadHistory(database, 'h1');

  assert.equal(targetAt(history, habit, '2026-12-05'), 1);
  assert.equal(targetAt(history, habit, '2026-12-09'), 3);
  assert.equal(completionPercent(habit, records['2026-12-05'], targetAt(history, habit, '2026-12-05')), 100, 'the old day still counts as done');
  assert.equal(completionPercent(habit, records['2026-12-09'], targetAt(history, habit, '2026-12-09')), 33, 'the new day is measured against the new target');
  const rate = habitCompletionRate({ activity: habit, records, fromKey: '2026-12-01', toKey: '2026-12-11', history });
  assert.equal(rate.completed, 1, 'only the day completed under its own target counts');
});

test('S10: a record written at 23:59 belongs to that local day', () => {
  const late = new Date(2026, 11, 11, 23, 59, 0);
  assert.equal(dayKey(late), '2026-12-11', 'the local day is the one the user sees');
  const early = new Date(2026, 11, 11, 0, 1, 0);
  assert.equal(dayKey(early), '2026-12-11');
  const database = db();
  const habit = activity();
  insertActivity(database, habit);
  recordDay(database, 'h1', dayKey(late), 1, 1, true);
  const records = loadRecords(database, 'h1');
  const streak = habitStreak({ activity: habit, records, todayKey: '2026-12-11', fromKey: '2026-12-11' });
  assert.equal(streak.current, 1, 'a 23:59 record still completes that day');
});
