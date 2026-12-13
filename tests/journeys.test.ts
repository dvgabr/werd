import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { MIGRATIONS } from '../src/db/schema';
import { USER_TABLES } from '../src/db/tables';
import { buildBackup, restoreStatements } from '../src/db/backup-format';
import { prayerMetrics, fastingMetrics } from '../src/lib/analytics/engine';
import type { AnalyticsRows } from '../src/lib/analytics/engine';
import { completionPercent, isScheduledOn } from '../src/lib/habits';
import { collapsePending, queueStatement } from '../src/sync/outbox';
import { planApply } from '../src/sync/apply';
import type { SyncOp } from '../src/sync/types';
import type { Activity, DailyRecord, FastingRecord, PrayerRecord } from '../src/types';

/**
 * رحلات متكاملة على مستوى القاعدة والمحرّكات (Stage 6 §11).
 *
 * **دي اختبارات تكامل، مش E2E.** بتشغّل الترحيلات الحقيقية والـSQL الحقيقي
 * ومحرّكات التحليلات والعادات والمزامنة الحقيقية، لكن مفيش واجهة ولا جهاز ولا
 * محاكي: الضغط على الأزرار والتنقل والإشعارات مش مغطّى هنا.
 */

function db(): DatabaseSync {
  const d = new DatabaseSync(':memory:');
  d.exec('PRAGMA foreign_keys = ON;');
  for (const m of MIGRATIONS) for (const sql of m.statements) d.exec(sql);
  return d;
}

function emptyRows(): AnalyticsRows {
  return {
    activities: [],
    records: [],
    scheduleHistory: [],
    prayers: [],
    quran: [],
    dhikr: [],
    fasting: [],
    routines: [],
    routineRecords: [],
    memorization: [],
    reviews: [],
    hadithReads: [],
    tafsirReads: [],
  };
}

const prayer = (date: string, key: string, status: string): PrayerRecord => ({
  id: `p_${date}_${key}`,
  prayer: key as PrayerRecord['prayer'],
  date,
  scheduled: '05:00',
  actual: status === 'ontime' ? '05:05' : null,
  status: status as PrayerRecord['status'],
  congregation: null,
  notes: null,
});

function insertPrayer(d: DatabaseSync, rec: PrayerRecord): void {
  d.prepare(
    `INSERT INTO prayer_records (id, prayer, date, scheduled, actual, status, congregation, notes, updated_at, rev)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  ).run(rec.id, rec.prayer, rec.date, rec.scheduled, rec.actual, rec.status, null, null, `${rec.date}T06:00:00.000Z`, 1);
}

function prayerRowsFromDb(d: DatabaseSync, from: string, to: string): PrayerRecord[] {
  return (
    d.prepare('SELECT * FROM prayer_records WHERE date >= ? AND date <= ? ORDER BY date').all(from, to) as unknown as Record<string, unknown>[]
  ).map((r) => ({
    id: String(r.id),
    prayer: String(r.prayer) as PrayerRecord['prayer'],
    date: String(r.date),
    scheduled: r.scheduled == null ? null : String(r.scheduled),
    actual: r.actual == null ? null : String(r.actual),
    status: String(r.status) as PrayerRecord['status'],
    congregation: r.congregation == null ? null : Number(r.congregation) === 1,
    notes: r.notes == null ? null : String(r.notes),
  }));
}

test('J1: تسجيل صلاة يوصل للتحليلات بنفس الأرقام', () => {
  const d = db();
  insertPrayer(d, prayer('2026-12-10', 'fajr', 'ontime'));
  insertPrayer(d, prayer('2026-12-10', 'dhuhr', 'late'));
  insertPrayer(d, prayer('2026-12-10', 'asr', 'missed'));
  insertPrayer(d, prayer('2026-12-11', 'fajr', 'ontime'));

  const rows = { ...emptyRows(), prayers: prayerRowsFromDb(d, '2026-12-10', '2026-12-11') };
  const metrics = prayerMetrics(rows, { fromKey: '2026-12-10', toKey: '2026-12-11' }, '2026-12-11');
  // أربع صلوات مسجلة: اثنتان في وقتها أو متأخرة، واحدة فائتة، والباقي بدون سجل
  assert.equal(metrics.completed, 3, 'في وقتها + متأخرة');
  assert.equal(metrics.missed, 1);
  assert.equal(metrics.scheduled, 10, 'خمس صلوات في يومين');
  assert.equal(metrics.unrecorded, 6);
});

test('J2: عادة بجدول أيام معيّنة بتتحسب على أيامها بس', () => {
  const activity: Activity = {
    id: 'act_gym',
    key: 'gym',
    category: 'habit',
    titleAr: 'رياضة',
    titleEn: 'Gym',
    descAr: null,
    descEn: null,
    tracking: 'boolean',
    target: 1,
    unitAr: null,
    unitEn: null,
    frequency: 'days',
    days: '1,3',
    icon: null,
    sortOrder: 1,
    enabled: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    scheduleConfig: JSON.stringify({ kind: 'weekdays', weekdays: [1, 3] }),
    targetPeriod: 'day',
    paused: false,
  } as Activity;
  // 2026-12-14 يوم اثنين، 15 ثلاثاء، 16 أربعاء
  assert.equal(isScheduledOn(activity, '2026-12-14'), true);
  assert.equal(isScheduledOn(activity, '2026-12-15'), false);
  assert.equal(isScheduledOn(activity, '2026-12-16'), true);

  const done: DailyRecord = { id: 'r1', activityId: 'act_gym', date: '2026-12-14', value: 1, target: 1, completed: true, completedAt: '2026-12-14T18:00:00.000Z', notes: null };
  assert.equal(completionPercent(activity, done), 100);
  assert.equal(completionPercent(activity, null), 0);
});

test('J3: نسخة احتياطية ← استعادة على قاعدة تانية ← نفس أرقام التحليلات', () => {
  const source = db();
  insertPrayer(source, prayer('2026-12-10', 'fajr', 'ontime'));
  insertPrayer(source, prayer('2026-12-10', 'isha', 'late'));
  source.prepare(
    `INSERT INTO fasting_records (id, date, type, planned, completed, status, updated_at, rev) VALUES ('f1','2026-12-10','monday',1,1,'completed','2026-12-10T20:00:00.000Z',1)`,
  ).run();

  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const table of USER_TABLES) tables[table] = source.prepare(`SELECT * FROM ${table}`).all() as unknown as Record<string, unknown>[];
  const file = buildBackup({ tables, schemaVersion: 9 });

  const target = db();
  const allowed: Record<string, string[]> = {};
  for (const table of USER_TABLES) {
    allowed[table] = (target.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => c.name);
  }
  for (const stmt of restoreStatements(file, allowed)) target.prepare(stmt.sql).run(...(stmt.params as never[]));

  const before = prayerMetrics({ ...emptyRows(), prayers: prayerRowsFromDb(source, '2026-12-10', '2026-12-10') }, { fromKey: '2026-12-10', toKey: '2026-12-10' }, '2026-12-10');
  const after = prayerMetrics({ ...emptyRows(), prayers: prayerRowsFromDb(target, '2026-12-10', '2026-12-10') }, { fromKey: '2026-12-10', toKey: '2026-12-10' }, '2026-12-10');
  assert.deepEqual(after, before, 'الأرقام زي ما هي بعد الاستعادة');

  const fastRows = (target.prepare('SELECT * FROM fasting_records').all() as unknown as Record<string, unknown>[]).map(
    (r): FastingRecord => ({
      id: String(r.id),
      date: String(r.date),
      type: String(r.type),
      planned: Number(r.planned) === 1,
      completed: Number(r.completed) === 1,
      notes: r.notes == null ? null : String(r.notes),
      status: String(r.status) as FastingRecord['status'],
      startedAt: null,
      endedAt: null,
    }),
  );
  const fasting = fastingMetrics({ ...emptyRows(), fasting: fastRows }, { fromKey: '2026-12-10', toKey: '2026-12-10' }, '2026-12-10');
  assert.ok(fasting.completed >= 1, 'الصيام المكتمل وصل بعد الاستعادة');
});

test('J4: أوفلاين ← طابور ← مزامنة وهمية ← الطابور بيفضى والسجل بيفضل', () => {
  const d = db();
  const ops: SyncOp[] = [
    { id: 'op1', entityType: 'prayer_records', entityId: 'p1', op: 'upsert', payload: '{"id":"p1"}', createdAt: '2026-12-12T08:00:00.000Z', retryCount: 0, status: 'pending', lastError: null },
    { id: 'op2', entityType: 'prayer_records', entityId: 'p1', op: 'upsert', payload: '{"id":"p1","status":"late"}', createdAt: '2026-12-12T08:01:00.000Z', retryCount: 0, status: 'pending', lastError: null },
    { id: 'op3', entityType: 'bookmarks', entityId: 'b1', op: 'delete', payload: null, createdAt: '2026-12-12T08:02:00.000Z', retryCount: 0, status: 'pending', lastError: null },
  ];
  for (const op of ops) {
    const stmt = queueStatement(op);
    d.prepare(stmt.sql).run(...(stmt.params as never[]));
  }
  d.exec('INSERT INTO sync_capture_guard VALUES (1)');
  insertPrayer(d, prayer('2026-12-12', 'fajr', 'ontime'));
  d.exec('DELETE FROM sync_capture_guard');

  const queued = d.prepare("SELECT * FROM sync_ops WHERE status = 'pending'").all() as unknown as Record<string, unknown>[];
  const mapped: SyncOp[] = queued.map((r) => ({
    id: String(r.id),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    op: String(r.op) as SyncOp['op'],
    payload: r.payload == null ? null : String(r.payload),
    createdAt: String(r.created_at),
    retryCount: Number(r.retry_count),
    status: String(r.status) as SyncOp['status'],
    lastError: null,
  }));
  const collapsed = collapsePending(mapped);
  assert.equal(collapsed.length, 2, 'تعديلين لنفس الصلاة بقوا واحد');
  assert.equal(collapsed.find((o) => o.entityType === 'bookmarks')?.op, 'delete');

  // مزامنة وهمية: السيرفر قبل الكل
  // السيرفر قبل الطابور المضغوط؛ الصفوف القديمة المكررة بتتشال معاه
  const accepted = collapsed.map((o) => o.id);
  for (const id of accepted) d.prepare("UPDATE sync_ops SET status = 'sent' WHERE id = ?").run(id);
  d.prepare("DELETE FROM sync_ops WHERE entity_id IN (SELECT entity_id FROM sync_ops WHERE status = 'sent')").run();
  d.prepare("DELETE FROM sync_ops WHERE status = 'sent'").run();

  const left = d.prepare('SELECT COUNT(*) AS n FROM sync_ops').get() as { n: number };
  assert.equal(left.n, 0, 'الطابور فضى');
  const prayerLeft = d.prepare('SELECT COUNT(*) AS n FROM prayer_records').get() as { n: number };
  assert.equal(prayerLeft.n, 1, 'السجل المحلي فضل مكانه');
});

test('J5: تعديل من جهاز تاني بينزل محليًا، والتعارض الحقيقي بيستنى قرار', () => {
  const d = db();
  insertPrayer(d, prayer('2026-12-12', 'fajr', 'ontime'));
  d.prepare("UPDATE prayer_records SET rev = 1, updated_at = '2026-12-12T06:00:00.000Z' WHERE id = 'p_2026-12-12_fajr'").run();

  const localRows = d.prepare("SELECT * FROM prayer_records WHERE id = ?").all('p_2026-12-12_fajr') as unknown as Record<string, unknown>[];
  const local = new Map(
    localRows.map((r) => [
      `prayer_records:${String(r.id)}`,
      { rev: Number(r.rev), updatedAt: String(r.updated_at), deletedAt: null },
    ]),
  );

  const newer = planApply({
    local,
    changes: [{ entityType: 'prayer_records', entityId: 'p_2026-12-12_fajr', op: 'upsert', payload: '{"status":"late"}', updatedAt: '2026-12-12T09:00:00.000Z', rev: 2 }],
  });
  assert.equal(newer.write.length, 1, 'النسخة الأحدث بتتكتب');

  const conflict = planApply({
    local: new Map([['activities:a1', { rev: 2, updatedAt: '2026-12-12T10:00:00.000Z', deletedAt: null }]]),
    changes: [{ entityType: 'activities', entityId: 'a1', op: 'upsert', payload: '{}', updatedAt: '2026-12-12T10:00:00.000Z', rev: 3 }],
  });
  assert.equal(conflict.conflicts.length, 1, 'التعارض مش بيتحل بالتخمين');
});
