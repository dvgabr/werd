import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { addDaysKey } from '../src/lib/habits';
import { heatmapCells, reportCsv, reportHtml } from '../src/lib/analytics';
import { analyticsVersion, bumpAnalyticsVersion } from '../src/lib/analytics/version';
import {
  EMPTY_ROWS,
  adhkarGroupStats,
  buildInsights,
  buildReport,
  buildAnalytics,
  memorizationTotals,
  quranReadingStats,
  revisionTotals,
  categoryMetrics,
  compareValues,
  dayCount,
  isMeaningful,
  metricSet,
  previousRange,
  resolvePeriod,
} from '../src/lib/analytics';
import type { AnalyticsRows } from '../src/lib/analytics';
import { adhkarByGroup } from '../src/data/content';
import type { Activity, FastingRecord, PrayerRecord, Routine, RoutineRecord } from '../src/types';

/**
 * Analytics foundation tests. Rows are written with SQL into a database built
 * from the app's own migrations and then read back, so the numbers under test
 * come from stored data rather than objects shaped to pass.
 */

const TODAY = '2026-12-11'; // Friday

function db(): DatabaseSync {
  const database = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) for (const sql of migration.statements) database.exec(sql);
  return database;
}

function rowsFrom(database: DatabaseSync): AnalyticsRows {
  const activities = database
    .prepare('SELECT * FROM activities')
    .all()
    .map(
      (r): Activity =>
        ({
          id: String(r.id),
          key: r.key == null ? null : String(r.key),
          category: String(r.category) as Activity['category'],
          titleAr: String(r.title_ar),
          titleEn: String(r.title_en),
          descAr: null,
          descEn: null,
          tracking: String(r.tracking) as Activity['tracking'],
          target: Number(r.target),
          unitAr: null,
          unitEn: null,
          frequency: String(r.frequency) as Activity['frequency'],
          days: r.days == null ? null : String(r.days),
          icon: null,
          sortOrder: Number(r.sort_order),
          enabled: Number(r.enabled) === 1,
          archived: Number(r.archived) === 1,
          createdAt: String(r.created_at),
          scheduleConfig: r.schedule_config == null ? null : String(r.schedule_config),
          startDate: r.start_date == null ? null : String(r.start_date),
          endDate: r.end_date == null ? null : String(r.end_date),
          paused: Number(r.paused) === 1,
          targetPeriod: String(r.target_period) as Activity['targetPeriod'],
        }),
    );
  const records = database
    .prepare('SELECT * FROM daily_records')
    .all()
    .map((r) => ({
      id: String(r.id),
      activityId: String(r.activity_id),
      date: String(r.date),
      value: Number(r.value),
      target: Number(r.target),
      completed: Number(r.completed) === 1,
      completedAt: r.completed_at == null ? null : String(r.completed_at),
      notes: null,
    }));
  const prayers = database
    .prepare('SELECT * FROM prayer_records')
    .all()
    .map(
      (r): PrayerRecord =>
        ({
          id: String(r.id),
          prayer: String(r.prayer) as PrayerRecord['prayer'],
          date: String(r.date),
          scheduled: null,
          actual: null,
          status: String(r.status) as PrayerRecord['status'],
          congregation: null,
          notes: null,
        }),
    );
  const fasting = database
    .prepare('SELECT * FROM fasting_records')
    .all()
    .map(
      (r): FastingRecord =>
        ({
          id: String(r.id),
          date: String(r.date),
          type: String(r.type),
          planned: Number(r.planned) === 1,
          completed: Number(r.completed) === 1,
          notes: null,
          status: r.status == null ? undefined : (String(r.status) as FastingRecord['status']),
        }),
    );
  const routines = database
    .prepare('SELECT * FROM routines')
    .all()
    .map(
      (r): Routine =>
        ({
          id: String(r.id),
          nameAr: String(r.name_ar),
          nameEn: String(r.name_en),
          descAr: null,
          descEn: null,
          icon: null,
          preferredTime: null,
          reminderTime: null,
          activeDays: r.active_days == null ? null : String(r.active_days),
          enabled: Number(r.enabled) === 1,
          sortOrder: 0,
        }) as Routine,
    );
  const routineRecords = database
    .prepare('SELECT * FROM routine_records')
    .all()
    .map(
      (r): RoutineRecord =>
        ({
          id: String(r.id),
          routineId: String(r.routine_id),
          date: String(r.date),
          status: String(r.status) as RoutineRecord['status'],
          notes: null,
          completedAt: null,
        }),
    );
  return {
    ...EMPTY_ROWS,
    activities,
    records,
    prayers,
    fasting,
    routines,
    routineRecords,
    hadithReads: database
      .prepare('SELECT * FROM hadith_reads')
      .all()
      .map((r) => ({ id: String(r.id), hadithId: String(r.hadith_id), readAt: String(r.read_at), notes: null })),
    quran: database
      .prepare('SELECT * FROM quran_records')
      .all()
      .map((r) => ({
        id: String(r.id),
        date: String(r.date),
        surah: Number(r.surah),
        ayahStart: Number(r.ayah_start),
        ayahEnd: Number(r.ayah_end),
        pages: Number(r.pages),
        minutes: Number(r.minutes),
        kind: String(r.kind),
        notes: null,
      })),
    dhikr: database
      .prepare('SELECT * FROM dhikr_sessions')
      .all()
      .map((r) => ({
        id: String(r.id),
        dhikrId: String(r.dhikr_id),
        date: String(r.date),
        count: Number(r.count),
        target: Number(r.target),
        completedAt: r.completed_at == null ? null : String(r.completed_at),
      })),
    memorization: database
      .prepare('SELECT * FROM memorization')
      .all()
      .map((r) => ({
        id: String(r.id),
        surah: Number(r.surah),
        ayahStart: Number(r.ayah_start),
        ayahEnd: Number(r.ayah_end),
        kind: String(r.kind),
        quality: r.quality == null ? null : Number(r.quality),
        lastReview: null,
        nextReview: null,
        createdAt: String(r.created_at),
      })),
    reviews: database
      .prepare('SELECT * FROM memorization_reviews')
      .all()
      .map((r) => ({
        id: String(r.id),
        memorizationId: String(r.memorization_id),
        scheduledAt: String(r.scheduled_at),
        completedAt: r.completed_at == null ? null : String(r.completed_at),
        quality: r.quality == null ? null : Number(r.quality),
        notes: null,
      })),
    tafsirReads: database
      .prepare('SELECT * FROM tafsir_reads')
      .all()
      .map((r) => ({ id: String(r.id), tafsirId: String(r.tafsir_id), readAt: String(r.read_at), notes: null })),
  };
}

function addActivity(database: DatabaseSync, a: Partial<Activity> & { id: string; category: Activity['category'] }): void {
  database
    .prepare(
      `INSERT INTO activities (id, key, category, title_ar, title_en, tracking, target, frequency, days, sort_order, enabled, archived, created_at, schedule_config, target_period)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      a.id,
      a.key ?? a.id,
      a.category,
      a.titleAr ?? a.id,
      a.titleEn ?? a.id,
      a.tracking ?? 'boolean',
      a.target ?? 1,
      a.frequency ?? 'daily',
      a.days ?? null,
      0,
      a.enabled === false ? 0 : 1,
      a.archived ? 1 : 0,
      a.createdAt ?? '2026-01-01T00:00:00.000Z',
      a.scheduleConfig ?? null,
      a.targetPeriod ?? 'day',
    );
}

test('A1: period presets resolve to real local day bounds', () => {
  const week = resolvePeriod('thisWeek', TODAY);
  assert.deepEqual(week.range, { fromKey: '2026-12-06', toKey: TODAY }, 'Sunday 6 December to Friday 11');
  assert.equal(week.days, 6);
  const lastWeek = resolvePeriod('lastWeek', TODAY);
  assert.deepEqual(lastWeek.range, { fromKey: '2026-11-29', toKey: '2026-12-05' });
  assert.equal(lastWeek.days, 7);
  const lastMonth = resolvePeriod('lastMonth', TODAY);
  assert.deepEqual(lastMonth.range, { fromKey: '2026-11-01', toKey: '2026-11-30' });
  assert.equal(lastMonth.days, 30);
});

test('A2: February and leap years resolve without drifting', () => {
  const leap = resolvePeriod('lastMonth', '2028-03-05');
  assert.deepEqual(leap.range, { fromKey: '2028-02-01', toKey: '2028-02-29' }, '29 February 2028 exists');
  assert.equal(leap.days, 29);
  const january = resolvePeriod('lastMonth', '2027-01-10');
  assert.deepEqual(january.range, { fromKey: '2026-12-01', toKey: '2026-12-31' }, 'December of the previous year');
});

test('A3: the previous period is the same length and ends the day before', () => {
  const previous = previousRange({ fromKey: '2026-11-01', toKey: '2026-11-30' });
  assert.deepEqual(previous, { fromKey: '2026-10-02', toKey: '2026-10-31' });
  assert.equal(dayCount(previous!), 30);
  const custom = resolvePeriod('custom', TODAY, { fromKey: '2026-12-09', toKey: '2026-12-02' });
  assert.deepEqual(custom.range, { fromKey: '2026-12-02', toKey: '2026-12-09' }, 'reversed input is ordered');
});

test('A4: a zero baseline never produces an infinite percentage', () => {
  const up = compareValues(5, 0);
  assert.equal(up.direction, 'up');
  assert.equal(up.percentDelta, null);
  assert.equal(up.baseline, 'zero');
  assert.equal(up.delta, 5);
  const flat = compareValues(0, 0);
  assert.equal(flat.direction, 'same');
  assert.equal(flat.percentDelta, null);
  const down = compareValues(0, 4);
  assert.equal(down.direction, 'down');
  assert.equal(down.percentDelta, -100);
  const normal = compareValues(8, 4);
  assert.equal(normal.percentDelta, 100);
  assert.equal(isMeaningful(normal), true);
  assert.equal(isMeaningful(up), false, 'a zero baseline is not shown as a trend');
});

test('A5: prayer analytics keeps missed and unrecorded apart', () => {
  const database = db();
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  insert.run('p1', 'fajr', TODAY, 'ontime');
  insert.run('p2', 'dhuhr', TODAY, 'late');
  insert.run('p3', 'asr', TODAY, 'missed');
  insert.run('p4', 'maghrib', TODAY, 'none');
  const rows = rowsFrom(database);
  const metrics = categoryMetrics(rows, 'prayer', { fromKey: TODAY, toKey: TODAY }, TODAY);
  assert.equal(metrics.completed, 2);
  assert.equal(metrics.missed, 1, 'only a written miss is a miss');
  assert.equal(metrics.unrecorded, 2, 'the untouched prayer and the empty row are unrecorded');
  assert.equal(metrics.scheduled, 5);
  assert.equal(metrics.percent, 40);
});

test('A6: future days are never counted as scheduled or missing', () => {
  const rows = { ...EMPTY_ROWS };
  const week = resolvePeriod('thisWeek', TODAY);
  const future = { fromKey: '2026-12-06', toKey: '2026-12-20' };
  const metrics = categoryMetrics(rows, 'prayer', future, TODAY);
  assert.equal(metrics.scheduled, 30, 'six elapsed days times five prayers, nothing after today');
  assert.equal(week.days, 6);
});

test('A7: an activity category separates completed, partial, written-miss and no record', () => {
  const database = db();
  // Migrations seed the five rawatib activities; this test counts only its own.
  database.exec('DELETE FROM activities');
  addActivity(database, { id: 's1', category: 'sunnah', tracking: 'counter', target: 4 });
  const insert = database.prepare(
    'INSERT INTO daily_records (id, activity_id, date, value, target, completed) VALUES (?,?,?,?,?,?)',
  );
  insert.run('r1', 's1', '2026-12-08', 4, 4, 1);
  insert.run('r2', 's1', '2026-12-09', 2, 4, 0);
  insert.run('r3', 's1', '2026-12-10', 0, 4, 0);
  const rows = rowsFrom(database);
  const metrics = categoryMetrics(rows, 'sunnah', { fromKey: '2026-12-08', toKey: '2026-12-11' }, TODAY);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.partial, 1, 'two of four rakats is partial, not missed');
  assert.equal(metrics.missed, 1, 'a written zero is an explicit miss');
  assert.equal(metrics.unrecorded, 1, 'today has no record yet');
  assert.equal(metrics.scheduled, 4);
  assert.equal(metrics.percent, 25);
});

test('A8: an activity that is not scheduled that day is not counted at all', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  addActivity(database, {
    id: 'h1',
    category: 'habit',
    scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1] }), // Mondays
  });
  const rows = rowsFrom(database);
  const week = { fromKey: '2026-12-06', toKey: '2026-12-11' };
  const metrics = categoryMetrics(rows, 'habits', week, TODAY);
  assert.equal(metrics.scheduled, 1, 'only Monday 7 December');
  assert.equal(metrics.unrecorded, 1);
});

test('A9: the obligatory and voluntary numbers never merge into one score', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  const insertPrayer = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insertPrayer.run(`p-${prayer}`, prayer, TODAY, 'ontime');
  addActivity(database, { id: 'ad1', category: 'adhkar' });
  const rows = rowsFrom(database);
  const result = buildAnalytics({ rows, period: resolvePeriod('today', TODAY), todayKey: TODAY });
  assert.equal(result.required.current.percent, 100, 'all five prayers recorded');
  assert.equal(result.optional.current.percent, 0, 'adhkar not done, and it does not drag the prayer number down');
  const prayer = result.categories.find((c) => c.key === 'prayer');
  assert.equal(prayer?.metrics.percent, 100);
});

test('A10: a cancelled fast is not a missed fast, and a planned past day is', () => {
  const database = db();
  const insert = database.prepare('INSERT INTO fasting_records (id, date, type, planned, completed, status) VALUES (?,?,?,?,?,?)');
  insert.run('f1', '2026-12-07', 'monday', 1, 1, 'completed');
  insert.run('f2', '2026-12-08', 'other', 1, 0, 'cancelled');
  insert.run('f3', '2026-12-09', 'other', 1, 0, 'planned');
  const rows = rowsFrom(database);
  const metrics = categoryMetrics(rows, 'fasting', { fromKey: '2026-12-07', toKey: TODAY }, TODAY);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.missed, 1, 'only the planned day that passed without completion');
  assert.equal(metrics.scheduled, 2, 'the cancelled plan was never a commitment');
});

test('A11: Hadith and Tafsir are count measures, never completion scores', () => {
  const database = db();
  database.prepare('INSERT INTO hadith_reads (id, hadith_id, read_at) VALUES (?,?,?)').run('h1', 'x', `${TODAY}T08:00:00`);
  const rows = rowsFrom(database);
  const result = buildAnalytics({ rows, period: resolvePeriod('thisWeek', TODAY), todayKey: TODAY });
  const hadith = result.categories.find((c) => c.key === 'hadith');
  assert.equal(hadith?.measure, 'count');
  assert.equal(hadith?.metrics.completed, 1, 'one day with a read');
});

test('A12: a day with nothing recorded is not reported as a failed day', () => {
  const database = db();
  const rows = rowsFrom(database);
  const result = buildAnalytics({ rows, period: resolvePeriod('today', TODAY), todayKey: TODAY });
  assert.equal(result.days[0].state, 'unrecorded', 'no record is unknown, not missed');
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`p-${prayer}`, prayer, TODAY, 'missed');
  const allMissed = buildAnalytics({ rows: rowsFrom(database), period: resolvePeriod('today', TODAY), todayKey: TODAY });
  assert.equal(allMissed.days[0].state, 'missed', 'only five written misses make a missed day');
  assert.equal(metricSet({}).scheduled, 0);
});

test('A13: routines count their own scheduled days', () => {
  const database = db();
  database
    .prepare('INSERT INTO routines (id, name_ar, name_en, active_days, enabled, sort_order, created_at) VALUES (?,?,?,?,?,?,?)')
    .run('r1', 'روتين', 'Routine', '0,1,2,3,4,5,6', 1, 0, '2026-01-01T00:00:00.000Z');
  database
    .prepare('INSERT INTO routine_records (id, routine_id, date, status) VALUES (?,?,?,?)')
    .run('rr1', 'r1', '2026-12-09', 'completed');
  database
    .prepare('INSERT INTO routine_records (id, routine_id, date, status) VALUES (?,?,?,?)')
    .run('rr2', 'r1', '2026-12-10', 'partial');
  const rows = rowsFrom(database);
  const metrics = categoryMetrics(rows, 'routines', { fromKey: '2026-12-08', toKey: TODAY }, TODAY);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.partial, 1);
  assert.equal(metrics.unrecorded, 2);
  assert.equal(metrics.scheduled, 4);
});

test('A14: seeded rawatib are only expected from the day they exist', () => {
  const database = db();
  const rows = rowsFrom(database);
  const before = categoryMetrics(rows, 'sunnah', { fromKey: '2026-12-09', toKey: '2026-12-10' }, TODAY);
  assert.equal(before.scheduled, 0, 'the five rawatib did not exist on those days');
  const created = categoryMetrics(rows, 'sunnah', { fromKey: '2026-12-11', toKey: TODAY }, TODAY);
  assert.equal(created.scheduled, 5, 'from their creation day all five are expected');
  assert.equal(created.unrecorded, 5);
});

test('A15: the four metric groups never merge into one score', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  const insertPrayer = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insertPrayer.run(`p-${prayer}`, prayer, TODAY, 'ontime');
  addActivity(database, { id: 'h1', category: 'habit' });
  database
    .prepare('INSERT INTO daily_records (id, activity_id, date, value, target, completed) VALUES (?,?,?,?,?,?)')
    .run('r1', 'h1', TODAY, 1, 1, 1);
  const rows = rowsFrom(database);
  const result = buildAnalytics({ rows, period: resolvePeriod('today', TODAY), todayKey: TODAY });
  const required = result.groups.find((g) => g.key === 'required');
  const habits = result.groups.find((g) => g.key === 'habits');
  const voluntary = result.groups.find((g) => g.key === 'voluntary');
  assert.equal(required?.current.percent, 100);
  assert.equal(habits?.current.percent, 100);
  assert.equal(voluntary?.current.scheduled, 0, 'a habit is never counted as voluntary worship');
  assert.equal(required?.current.scheduled, 5, 'the prayer group holds prayers only');
});

test('B1: Quran reading totals count pages, Ayahs, minutes and reading days separately', () => {
  const database = db();
  const insert = database.prepare(
    'INSERT INTO quran_records (id, date, surah, ayah_start, ayah_end, pages, minutes, kind) VALUES (?,?,?,?,?,?,?,?)',
  );
  insert.run('q1', '2026-12-09', 2, 1, 10, 1.5, 12, 'reading');
  insert.run('q2', '2026-12-09', 2, 11, 20, 1.5, 8, 'reading');
  insert.run('q3', '2026-12-10', 3, 1, 5, 1, 5, 'reading');
  const rows = rowsFrom(database);
  const stats = quranReadingStats(rows, { fromKey: '2026-12-09', toKey: '2026-12-11' });
  assert.equal(stats.pages, 4);
  assert.equal(stats.ayat, 25, '10 + 10 + 5 Ayahs, counted from the ranges actually recorded');
  assert.equal(stats.minutes, 25);
  assert.equal(stats.sessions, 3);
  assert.equal(stats.daysRead, 2, 'two distinct days, not three sessions');
  assert.equal(stats.averageDailyPages, 1.3, 'four pages over three days');
});

test('B2: overlapping memorization ranges count each Ayah once', () => {
  const database = db();
  const insert = database.prepare('INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, created_at) VALUES (?,?,?,?,?,?)');
  insert.run('m1', 2, 1, 10, 'new', '2026-12-01T00:00:00.000Z');
  insert.run('m2', 2, 5, 15, 'new', '2026-12-05T00:00:00.000Z'); // overlaps 5..10
  insert.run('m3', 2, 16, 20, 'new', '2026-12-06T00:00:00.000Z');
  const rows = rowsFrom(database);
  const totals = memorizationTotals(rows);
  assert.equal(totals.ranges, 3);
  assert.equal(totals.memorizedAyat, 20, 'Ayahs 1..20 once, not 10 + 11 + 5');
});

test('B3: revision totals separate completed, due today and overdue', () => {
  const database = db();
  database.prepare('INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, created_at) VALUES (?,?,?,?,?,?)').run('m1', 2, 1, 5, 'new', '2026-11-01T00:00:00.000Z');
  const insert = database.prepare('INSERT INTO memorization_reviews (id, memorization_id, scheduled_at, completed_at) VALUES (?,?,?,?)');
  insert.run('r1', 'm1', '2026-12-09T08:00:00', '2026-12-09T20:00:00'); // done in range
  insert.run('r2', 'm1', '2026-12-10T08:00:00', null); // overdue
  insert.run('r3', 'm1', `${TODAY}T08:00:00`, null); // due today
  const rows = rowsFrom(database);
  const totals = revisionTotals(rows, { fromKey: '2026-12-09', toKey: TODAY }, TODAY);
  assert.equal(totals.completed, 1);
  assert.equal(totals.overdue, 1, 'only the review that passed its day unfinished');
  assert.equal(totals.due, 1);
});

test('B4: an Adhkar collection counts only when every entry is finished', () => {
  const database = db();
  const morning = adhkarByGroup('morning');
  const insert = database.prepare('INSERT INTO dhikr_sessions (id, dhikr_id, date, count, target, completed_at) VALUES (?,?,?,?,?,?)');
  // Every entry finished on 9 December.
  for (const item of morning) insert.run(`s-${item.id}-09`, item.id, '2026-12-09', item.count, item.count, `2026-12-09T07:00:00`);
  // Only the first entry finished on 10 December.
  insert.run(`s-${morning[0].id}-10`, morning[0].id, '2026-12-10', morning[0].count, morning[0].count, `2026-12-10T07:00:00`);
  const rows = rowsFrom(database);
  const result = adhkarGroupStats(rows, { fromKey: '2026-12-09', toKey: '2026-12-10' }, '2026-12-10');
  const group = result.groups.find((g) => g.key === 'morning');
  assert.equal(group?.completedDays, 1, 'the half-finished day is not a completed collection');
  assert.equal(group?.total, morning.length);
  assert.equal(result.days, 2);
  assert.equal(group?.percent, 50);
});

test('C1: the weekly report builds its days, best day and prayer summary from records', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`a-${prayer}`, prayer, '2026-12-08', 'ontime');
  insert.run('b-fajr', 'fajr', '2026-12-09', 'missed');
  const rows = rowsFrom(database);
  const report = buildReport({ rows, scope: 'weekly', todayKey: TODAY });
  assert.equal(report.days.length, 6, 'Sunday 6 December to Friday 11 December');
  assert.equal(report.bestDay?.key, '2026-12-08', 'the day all five prayers were recorded');
  assert.equal(report.weakestDay?.key, '2026-12-06', 'the earliest day with nothing recorded');
  const fajr = report.prayers.find((p) => p.prayer === 'fajr');
  assert.equal(fajr?.scheduled, 6);
  assert.equal(fajr?.completed, 1);
  assert.equal(fajr?.missed, 1, 'the written miss stays separate from the five unrecorded days');
  assert.equal(fajr?.unrecorded, 4);
  assert.equal(report.analytics.required.current.completed, 5);
});

test('C2: the yearly report lists every elapsed month, never a future one', () => {
  const database = db();
  const rows = rowsFrom(database);
  const report = buildReport({ rows, scope: 'yearly', todayKey: TODAY });
  assert.equal(report.months.length, 12, 'January to December, because the period ends today in December');
  assert.equal(report.months[0].monthKey, '2026-01');
  assert.equal(report.months[report.months.length - 1].monthKey, '2026-12');
  const june = resolvePeriod('custom', TODAY, { fromKey: '2026-06-15', toKey: '2026-06-15' });
  assert.equal(june.days, 1);
  const early = buildReport({ rows, scope: 'yearly', todayKey: '2026-03-02' });
  assert.equal(early.months.length, 3, 'March is the last month that has started');
});

test('C3: a report never invents a comparison when the previous period is empty', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)').run('p1', 'fajr', TODAY, 'ontime');
  const rows = rowsFrom(database);
  const report = buildReport({ rows, scope: 'daily', todayKey: TODAY });
  assert.equal(report.analytics.required.current.completed, 1);
  assert.equal(report.requiredComparison?.baseline, 'zero', 'yesterday had nothing, so no percentage is claimed');
  assert.equal(report.requiredComparison?.percentDelta, null);
});

test('D1: an empty history produces no insights at all', () => {
  const database = db();
  const rows = rowsFrom(database);
  assert.deepEqual(buildInsights({ rows, todayKey: TODAY }), []);
});

test('D2: a habit with only a few scheduled days is never called a failure', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  addActivity(database, { id: 'h1', category: 'habit' });
  const insert = database.prepare('INSERT INTO daily_records (id, activity_id, date, value, target, completed) VALUES (?,?,?,?,?,?)');
  insert.run('r1', 'h1', '2026-12-09', 0, 1, 0);
  insert.run('r2', 'h1', '2026-12-10', 0, 1, 0);
  const rows = rowsFrom(database);
  const insights = buildInsights({ rows, todayKey: '2026-12-11' });
  assert.equal(insights.filter((i) => i.category === 'habits').length, 0, 'two scheduled days is not evidence');
});

test('D3: a real improvement is reported with its evidence and confidence', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  // Previous 28 days: two prayers a day. Current 28 days: all five.
  for (let i = 28; i < 56; i += 1) {
    const day = addDaysKey(TODAY, -i);
    for (const prayer of ['fajr', 'dhuhr']) insert.run(`p-${day}-${prayer}`, prayer, day, 'ontime');
  }
  for (let i = 0; i < 28; i += 1) {
    const day = addDaysKey(TODAY, -i);
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`c-${day}-${prayer}`, prayer, day, 'ontime');
  }
  const rows = rowsFrom(database);
  const insights = buildInsights({ rows, todayKey: TODAY });
  const prayer = insights.find((i) => i.category === 'prayer');
  assert.ok(prayer, 'the change is large enough to report');
  assert.equal(prayer?.kind, 'trend');
  assert.equal(prayer?.titleKey, 'analytics.insight.trend.up.title');
  assert.equal(prayer?.vars.current, 140);
  assert.equal(prayer?.vars.previous, 56);
  assert.equal(prayer?.confidence, 'high');
  assert.equal(insights.filter((i) => i.id === prayer?.id).length, 1, 'the same insight is never repeated');
});

test('D4: overdue revisions raise one honest insight, and only when there are several', () => {
  const database = db();
  database.prepare('INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, created_at) VALUES (?,?,?,?,?,?)').run('m1', 2, 1, 5, 'new', '2026-10-01T00:00:00.000Z');
  const insert = database.prepare('INSERT INTO memorization_reviews (id, memorization_id, scheduled_at, completed_at) VALUES (?,?,?,?)');
  insert.run('r1', 'm1', '2026-12-08T08:00:00', null);
  insert.run('r2', 'm1', '2026-12-09T08:00:00', null);
  const rows = rowsFrom(database);
  assert.equal(buildInsights({ rows, todayKey: TODAY }).filter((i) => i.category === 'revision').length, 0, 'two overdue is not a pattern');
  insert.run('r3', 'm1', '2026-12-10T08:00:00', null);
  const insights = buildInsights({ rows: rowsFrom(database), todayKey: TODAY });
  const revision = insights.filter((i) => i.category === 'revision');
  assert.equal(revision.length, 1);
  assert.equal(revision[0].confidence, 'medium');
  assert.equal(revision[0].vars.count, 3);
});

test('E1: the calendar keeps the five states apart, including not scheduled', () => {
  const database = db();
  database.exec('DELETE FROM activities');
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`a-${prayer}`, prayer, '2026-12-08', 'ontime');
  insert.run('b1', 'fajr', '2026-12-09', 'ontime');
  insert.run('b2', 'dhuhr', '2026-12-09', 'late');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`c-${prayer}`, prayer, '2026-12-10', 'missed');
  const rows = rowsFrom(database);
  const cells = heatmapCells({ rows, range: { fromKey: '2026-12-08', toKey: '2026-12-11' }, category: 'prayer', todayKey: '2026-12-11' });
  assert.equal(cells[0].state, 'completed');
  assert.equal(cells[1].state, 'partial', 'two of five is partial, not missed');
  assert.equal(cells[2].state, 'missed', 'five written misses');
  assert.equal(cells[3].state, 'unrecorded', 'today has nothing written, which is not the same as missed');
  const habits = heatmapCells({ rows, range: { fromKey: '2026-12-08', toKey: '2026-12-08' }, category: 'habits', todayKey: '2026-12-11' });
  assert.equal(habits[0].state, 'notScheduled', 'no habits exist, so nothing was expected');
});

test('F1: the CSV has a header, one row per day and a byte-order mark for Excel', () => {
  const database = db();
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`a-${prayer}`, prayer, TODAY, 'ontime');
  database.prepare('INSERT INTO quran_records (id, date, surah, ayah_start, ayah_end, pages, minutes, kind) VALUES (?,?,?,?,?,?,?,?)').run('q1', TODAY, 2, 1, 5, 1, 6, 'reading');
  const rows = rowsFrom(database);
  const report = buildReport({ rows, scope: 'weekly', todayKey: TODAY });
  const csv = reportCsv(report, 'ar');
  assert.ok(csv.startsWith('\uFEFF'), 'the BOM is what makes Excel read Arabic');
  const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
  assert.equal(lines.length, report.days.length + 1, 'one header plus one row per day');
  assert.ok(lines[0].includes('التاريخ'));
  const todayLine = lines.find((l) => l.startsWith(TODAY));
  assert.ok(todayLine, 'today has its own row');
  const cells = todayLine!.split(',');
  assert.equal(cells[3], '5', 'five prayers completed');
  assert.equal(cells[9], '1', 'one page read');
  assert.equal(cells[10], '5', 'five Ayahs read');
});

test('F2: the printable report is RTL Arabic and carries the same numbers', () => {
  const database = db();
  const insert = database.prepare('INSERT INTO prayer_records (id, prayer, date, status) VALUES (?,?,?,?)');
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) insert.run(`a-${prayer}`, prayer, TODAY, 'ontime');
  const rows = rowsFrom(database);
  const report = buildReport({ rows, scope: 'daily', todayKey: TODAY });
  const html = reportHtml(report, 'ar');
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('تقرير التقدم'));
  assert.ok(html.includes('الفرائض'));
  assert.ok(html.includes('5'), 'the completed count is in the report');
  assert.ok(!html.includes('undefined'));
});

test('G1: every analytics write bumps the version the cache is keyed on', () => {
  const before = analyticsVersion();
  bumpAnalyticsVersion();
  assert.equal(analyticsVersion(), before + 1, 'a write makes the next read recompute');
  bumpAnalyticsVersion();
  assert.equal(analyticsVersion(), before + 2);
});
