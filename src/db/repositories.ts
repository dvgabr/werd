import { naturalId } from './natural-keys';
import { serializeLocalWrite } from './sync-write';
import { SQL_HADITH_READS_RANGE, SQL_REVIEWS_RANGE, SQL_SESSIONS_RANGE, SQL_TAFSIR_READS_RANGE } from './queries';
import { getDb } from './index';
import { bumpAnalyticsVersion } from '../lib/analytics/version';
import type {
  HabitCategory,
  IslamicEvent,
  Routine,
  RoutineRecord,
  RoutineStep,
  ScheduleHistoryEntry,
  TargetPeriod,
  Activity,
  Bookmark,
  BookmarkCollection,
  HadithRead,
  MemorizationReview,
  ReadingSession,
  TafsirRead,
  DailyRecord,
  CustomDhikr,
  DhikrSession,
  FastingRecord,
  Memorization,
  PrayerKey,
  PrayerRecord,
  PrayerStatus,
  QuranRecord,
  Reminder,
  Settings,
} from '../types';

type Row = Record<string, unknown>;

const bool = (v: unknown) => Number(v) === 1;
const toBool = (v: boolean | null | undefined) => (v == null ? null : v ? 1 : 0);

/* ---------------------------------- settings --------------------------------- */

export async function loadSettingsRow(): Promise<Partial<Settings>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings WHERE deleted_at IS NULL');
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch {
      out[r.key] = r.value;
    }
  }
  return out as Partial<Settings>;
}

export async function saveSettingsPatch(patch: Partial<Settings>): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    const entries = Object.entries(patch);
    if (!entries.length) return;
    await db.withTransactionAsync(async () => {
      for (const [key, value] of entries) {
        await db.runAsync(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          key,
          JSON.stringify(value),
        );
      }
    });
  });
}

/* --------------------------------- activities -------------------------------- */

function mapActivity(r: Row): Activity {
  return {
    id: String(r.id),
    key: r.key == null ? null : String(r.key),
    category: String(r.category) as Activity['category'],
    titleAr: String(r.title_ar),
    titleEn: String(r.title_en),
    descAr: r.desc_ar == null ? null : String(r.desc_ar),
    descEn: r.desc_en == null ? null : String(r.desc_en),
    tracking: String(r.tracking) as Activity['tracking'],
    target: Number(r.target),
    unitAr: r.unit_ar == null ? null : String(r.unit_ar),
    unitEn: r.unit_en == null ? null : String(r.unit_en),
    frequency: String(r.frequency) as Activity['frequency'],
    days: r.days == null ? null : String(r.days),
    icon: r.icon == null ? null : String(r.icon),
    sortOrder: Number(r.sort_order),
    enabled: bool(r.enabled),
    archived: bool(r.archived),
    createdAt: String(r.created_at),
    categoryId: r.category_id == null ? null : String(r.category_id),
    color: r.color == null ? null : String(r.color),
    verification: (r.verification == null ? 'personal' : String(r.verification)) as Activity['verification'],
    scheduleConfig: r.schedule_config == null ? null : String(r.schedule_config),
    checklist: r.checklist == null ? null : String(r.checklist),
    startDate: r.start_date == null ? null : String(r.start_date),
    endDate: r.end_date == null ? null : String(r.end_date),
    paused: bool(r.paused),
    targetPeriod: (r.target_period == null ? 'day' : String(r.target_period)) as Activity['targetPeriod'],
    updatedAt: r.updated_at == null ? null : String(r.updated_at),
  };
}

export async function listActivities(includeDeleted = false): Promise<Activity[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM activities WHERE (? OR deleted_at IS NULL) ORDER BY sort_order ASC, created_at ASC', includeDeleted ? 1 : 0);
  return rows.map(mapActivity);
}

export async function insertActivity(a: Activity): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO activities
        (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, unit_ar, unit_en, frequency, days, icon, sort_order, enabled, archived, created_at,
         category_id, color, verification, schedule_config, checklist, start_date, end_date, paused, target_period, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      a.id,
      a.key,
      a.category,
      a.titleAr,
      a.titleEn,
      a.descAr,
      a.descEn,
      a.tracking,
      a.target,
      a.unitAr,
      a.unitEn,
      a.frequency,
      a.days,
      a.icon,
      a.sortOrder,
      a.enabled ? 1 : 0,
      a.archived ? 1 : 0,
      a.createdAt,
      a.categoryId ?? null,
      a.color ?? null,
      a.verification ?? 'personal',
      a.scheduleConfig ?? null,
      a.checklist ?? null,
      a.startDate ?? null,
      a.endDate ?? null,
      a.paused ? 1 : 0,
      a.targetPeriod ?? 'day',
      a.updatedAt ?? a.createdAt,
    );
    bumpAnalyticsVersion();
  });
}

export async function updateActivity(a: Activity): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `UPDATE activities SET category=?, title_ar=?, title_en=?, desc_ar=?, desc_en=?, tracking=?, target=?,
        unit_ar=?, unit_en=?, frequency=?, days=?, icon=?, sort_order=?, enabled=?, archived=?,
        category_id=?, color=?, verification=?, schedule_config=?, checklist=?, start_date=?, end_date=?, paused=?, target_period=?, updated_at=? WHERE id=?`,
      a.category,
      a.titleAr,
      a.titleEn,
      a.descAr,
      a.descEn,
      a.tracking,
      a.target,
      a.unitAr,
      a.unitEn,
      a.frequency,
      a.days,
      a.icon,
      a.sortOrder,
      a.enabled ? 1 : 0,
      a.archived ? 1 : 0,
      a.categoryId ?? null,
      a.color ?? null,
      a.verification ?? 'personal',
      a.scheduleConfig ?? null,
      a.checklist ?? null,
      a.startDate ?? null,
      a.endDate ?? null,
      a.paused ? 1 : 0,
      a.targetPeriod ?? 'day',
      a.updatedAt ?? new Date().toISOString(),
      a.id,
    );
    bumpAnalyticsVersion();
  });
}

/** Hide an activity without losing its history: past records stay in the database. */
export async function archiveActivity(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE activities SET archived = 1, enabled = 0 WHERE id = ?', id);
      await db.runAsync('DELETE FROM reminders WHERE activity_id = ?', id);
    });
    bumpAnalyticsVersion();
  });
}

export async function deleteActivity(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM daily_records WHERE activity_id = ?', id);
      await db.runAsync('DELETE FROM reminders WHERE activity_id = ?', id);
      await db.runAsync('DELETE FROM activities WHERE id = ?', id);
    });
    bumpAnalyticsVersion();
  });
}

/* ------------------------------- daily records ------------------------------- */

function mapDaily(r: Row): DailyRecord {
  return {
    id: String(r.id),
    activityId: String(r.activity_id),
    date: String(r.date),
    value: Number(r.value),
    target: Number(r.target),
    completed: bool(r.completed),
    completedAt: r.completed_at == null ? null : String(r.completed_at),
    notes: r.notes == null ? null : String(r.notes),
  };
}

export async function recordsForDate(date: string): Promise<DailyRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM daily_records WHERE deleted_at IS NULL AND date = ?', date);
  return rows.map(mapDaily);
}

export async function recordsBetween(from: string, to: string): Promise<DailyRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM daily_records WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date ASC', from, to);
  return rows.map(mapDaily);
}

export async function upsertDaily(rec: DailyRecord): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO daily_records (id, activity_id, date, value, target, completed, completed_at, notes)
       VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(activity_id, date) DO UPDATE SET
         value = excluded.value, target = excluded.target, completed = excluded.completed,
         completed_at = excluded.completed_at, notes = excluded.notes`,
      naturalId('daily_records', rec.activityId, rec.date),
      rec.activityId,
      rec.date,
      rec.value,
      rec.target,
      rec.completed ? 1 : 0,
      rec.completedAt,
      rec.notes,
    );
    bumpAnalyticsVersion();
  });
}

/* ------------------------------ prayer records ------------------------------- */

function mapPrayer(r: Row): PrayerRecord {
  return {
    id: String(r.id),
    prayer: String(r.prayer) as PrayerKey,
    date: String(r.date),
    scheduled: r.scheduled == null ? null : String(r.scheduled),
    actual: r.actual == null ? null : String(r.actual),
    status: String(r.status) as PrayerStatus,
    congregation: r.congregation == null ? null : bool(r.congregation),
    notes: r.notes == null ? null : String(r.notes),
  };
}

export async function prayersForDate(date: string): Promise<PrayerRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM prayer_records WHERE deleted_at IS NULL AND date = ?', date);
  return rows.map(mapPrayer);
}

export async function prayersBetween(from: string, to: string): Promise<PrayerRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM prayer_records WHERE deleted_at IS NULL AND date >= ? AND date <= ?', from, to);
  return rows.map(mapPrayer);
}

export async function upsertPrayer(rec: PrayerRecord): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO prayer_records (id, prayer, date, scheduled, actual, status, congregation, notes)
       VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(prayer, date) DO UPDATE SET
         scheduled = excluded.scheduled, actual = excluded.actual, status = excluded.status,
         congregation = excluded.congregation, notes = excluded.notes`,
      naturalId('prayer_records', rec.prayer, rec.date),
      rec.prayer,
      rec.date,
      rec.scheduled,
      rec.actual,
      rec.status,
      toBool(rec.congregation),
      rec.notes,
    );
    bumpAnalyticsVersion();
  });
}

/* ---------------------------------- dhikr ----------------------------------- */

function mapDhikr(r: Row): DhikrSession {
  return {
    id: String(r.id),
    dhikrId: String(r.dhikr_id),
    date: String(r.date),
    count: Number(r.count),
    target: Number(r.target),
    completedAt: r.completed_at == null ? null : String(r.completed_at),
  };
}

export async function listCustomDhikr(): Promise<CustomDhikr[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM custom_dhikr WHERE deleted_at IS NULL ORDER BY created_at ASC');
  return rows.map((r) => ({
    id: String(r.id),
    text: String(r.text),
    target: Number(r.target),
    createdAt: String(r.created_at),
  }));
}

export async function insertCustomDhikr(rec: CustomDhikr): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO custom_dhikr (id, text, target, created_at) VALUES (?,?,?,?)',
      rec.id,
      rec.text,
      rec.target,
      rec.createdAt,
    );
  });
}

export async function deleteCustomDhikr(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM dhikr_sessions WHERE dhikr_id = ?', `tasbeeh_${id}`);
      await db.runAsync('DELETE FROM custom_dhikr WHERE id = ?', id);
    });
  });
}

export async function dhikrForDate(date: string): Promise<DhikrSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM dhikr_sessions WHERE deleted_at IS NULL AND date = ?', date);
  return rows.map(mapDhikr);
}

export async function dhikrBetween(from: string, to: string): Promise<DhikrSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM dhikr_sessions WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date ASC', from, to);
  return rows.map(mapDhikr);
}

export async function upsertDhikr(rec: DhikrSession): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO dhikr_sessions (id, dhikr_id, date, count, target, completed_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(dhikr_id, date) DO UPDATE SET count = excluded.count, target = excluded.target, completed_at = excluded.completed_at`,
      naturalId('dhikr_sessions', rec.dhikrId, rec.date),
      rec.dhikrId,
      rec.date,
      rec.count,
      rec.target,
      rec.completedAt,
    );
    bumpAnalyticsVersion();
  });
}

/* ---------------------------------- fasting --------------------------------- */

function mapFasting(r: Row): FastingRecord {
  return {
    id: String(r.id),
    date: String(r.date),
    type: String(r.type),
    planned: bool(r.planned),
    completed: bool(r.completed),
    notes: r.notes == null ? null : String(r.notes),
    status: (r.status == null ? (bool(r.completed) ? 'completed' : bool(r.planned) ? 'planned' : 'planned') : String(r.status)) as FastingRecord['status'],
    startedAt: r.started_at == null ? null : String(r.started_at),
    endedAt: r.ended_at == null ? null : String(r.ended_at),
  };
}

export async function fastingForDate(date: string): Promise<FastingRecord | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT * FROM fasting_records WHERE deleted_at IS NULL AND date = ?', date);
  return row ? mapFasting(row) : null;
}

export async function fastingBetween(from: string, to: string): Promise<FastingRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM fasting_records WHERE deleted_at IS NULL AND date >= ? AND date <= ?', from, to);
  return rows.map(mapFasting);
}

export async function upsertFasting(rec: FastingRecord): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO fasting_records (id, date, type, planned, completed, notes, status, started_at, ended_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(date) DO UPDATE SET type = excluded.type, planned = excluded.planned, completed = excluded.completed,
         notes = excluded.notes, status = excluded.status, started_at = excluded.started_at, ended_at = excluded.ended_at`,
      naturalId('fasting_records', rec.date),
      rec.date,
      rec.type,
      rec.planned ? 1 : 0,
      rec.completed ? 1 : 0,
      rec.notes,
      rec.status ?? (rec.completed ? 'completed' : 'planned'),
      rec.startedAt ?? null,
      rec.endedAt ?? null,
    );
    bumpAnalyticsVersion();
  });
}

/* ---------------------------------- quran ----------------------------------- */

export async function quranBetween(from: string, to: string): Promise<QuranRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM quran_records WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date ASC', from, to);
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.date),
    surah: Number(r.surah),
    ayahStart: Number(r.ayah_start),
    ayahEnd: Number(r.ayah_end),
    pages: Number(r.pages),
    minutes: Number(r.minutes),
    kind: String(r.kind) as QuranRecord['kind'],
    notes: r.notes == null ? null : String(r.notes),
  }));
}

export async function insertQuran(rec: QuranRecord): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO quran_records (id, date, surah, ayah_start, ayah_end, pages, minutes, kind, notes) VALUES (?,?,?,?,?,?,?,?,?)',
      rec.id,
      rec.date,
      rec.surah,
      rec.ayahStart,
      rec.ayahEnd,
      rec.pages,
      rec.minutes,
      rec.kind,
      rec.notes,
    );
    bumpAnalyticsVersion();
  });
}

export async function deleteQuranRecords(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `DELETE FROM quran_records WHERE id IN (${ids.map(() => '?').join(',')})`,
      ...ids,
    );
    bumpAnalyticsVersion();
  });
}

/* ------------------------------- memorization -------------------------------- */

function mapMemorization(r: Row): Memorization {
  return {
    id: String(r.id),
    surah: Number(r.surah),
    ayahStart: Number(r.ayah_start),
    ayahEnd: Number(r.ayah_end),
    kind: String(r.kind) as Memorization['kind'],
    quality: r.quality == null ? null : Number(r.quality),
    lastReview: r.last_review == null ? null : String(r.last_review),
    nextReview: r.next_review == null ? null : String(r.next_review),
    createdAt: String(r.created_at),
    notes: r.notes == null ? null : String(r.notes),
    difficulty: r.difficulty == null ? null : (String(r.difficulty) as Memorization['difficulty']),
    durationMinutes: Number(r.duration_minutes ?? 0),
    type: (r.type == null ? 'new' : String(r.type)) as Memorization['type'],
  };
}

export async function listMemorization(): Promise<Memorization[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM memorization WHERE deleted_at IS NULL ORDER BY created_at DESC');
  return rows.map(mapMemorization);
}

export async function insertMemorization(rec: Memorization): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO memorization (id, surah, ayah_start, ayah_end, kind, quality, last_review, next_review, created_at, notes, difficulty, duration_minutes, type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      rec.id,
      rec.surah,
      rec.ayahStart,
      rec.ayahEnd,
      rec.kind,
      rec.quality,
      rec.lastReview,
      rec.nextReview,
      rec.createdAt,
      rec.notes,
      rec.difficulty,
      rec.durationMinutes,
      rec.type,
    );
    bumpAnalyticsVersion();
  });
}

export async function updateMemorization(rec: Memorization): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'UPDATE memorization SET quality = ?, last_review = ?, next_review = ?, kind = ?, ayah_start = ?, ayah_end = ?, notes = ?, difficulty = ?, duration_minutes = ?, type = ? WHERE id = ?',
      rec.quality,
      rec.lastReview,
      rec.nextReview,
      rec.kind,
      rec.ayahStart,
      rec.ayahEnd,
      rec.notes,
      rec.difficulty,
      rec.durationMinutes,
      rec.type,
      rec.id,
    );
    bumpAnalyticsVersion();
  });
}

export async function deleteMemorization(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM memorization WHERE id = ?', id);
    bumpAnalyticsVersion();
  });
}

/* -------------------------------- reminders --------------------------------- */

export async function listReminders(): Promise<Reminder[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM reminders WHERE deleted_at IS NULL');
  return rows.map((r) => ({
    id: String(r.id),
    activityId: String(r.activity_id),
    time: String(r.time),
    days: r.days == null ? null : String(r.days),
    enabled: bool(r.enabled),
  }));
}

export async function deleteReminder(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM reminders WHERE id = ?', id);
  });
}

export async function upsertReminder(rec: Reminder): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO reminders (id, activity_id, time, days, enabled) VALUES (?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET time = excluded.time, days = excluded.days, enabled = excluded.enabled`,
      rec.id,
      rec.activityId,
      rec.time,
      rec.days,
      rec.enabled ? 1 : 0,
    );
  });
}

/* -------------------------------- bookmarks --------------------------------- */

export async function listBookmarks(): Promise<Bookmark[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM bookmarks WHERE deleted_at IS NULL ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: String(r.id),
    contentType: String(r.content_type),
    reference: String(r.reference),
    notes: r.notes == null ? null : String(r.notes),
    createdAt: String(r.created_at),
    collectionId: r.collection_id == null ? null : String(r.collection_id),
  }));
}

export async function updateBookmarkNotes(id: string, notes: string | null): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE bookmarks SET notes = ? WHERE id = ?', notes, id);
  });
}

export async function deleteBookmark(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM bookmarks WHERE id = ?', id);
  });
}

export async function insertBookmark(b: Bookmark): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO bookmarks (id, content_type, reference, notes, created_at, collection_id) VALUES (?,?,?,?,?,?)',
      b.id,
      b.contentType,
      b.reference,
      b.notes,
      b.createdAt,
      b.collectionId ?? null,
    );
  });
}

/* ----------------------------- activity snapshots ---------------------------- */
/* Frozen copy of "which activities were due, with what target" for a given day,
   so editing or disabling an activity later never rewrites past percentages. */

export type ActivitySnapshot = {
  date: string;
  activityId: string;
  category: string;
  key: string | null;
  titleAr: string;
  titleEn: string;
  target: number;
};

export async function snapshotsBetween(from: string, to: string): Promise<ActivitySnapshot[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM activity_snapshots WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date ASC',
    from,
    to,
  );
  return rows.map((r) => ({
    date: String(r.date),
    activityId: String(r.activity_id),
    category: String(r.category),
    key: r.key == null ? null : String(r.key),
    titleAr: String(r.title_ar),
    titleEn: String(r.title_en),
    target: Number(r.target),
  }));
}

export async function snapshotForDate(date: string): Promise<ActivitySnapshot[]> {
  return snapshotsBetween(date, date);
}

/** Writes the day's snapshot only if that day has none yet. */
export async function freezeDay(date: string, rows: ActivitySnapshot[]): Promise<void> {
  return serializeLocalWrite(async () => {
    if (!rows.length) return;
    const db = await getDb();
    const existing = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM activity_snapshots WHERE deleted_at IS NULL AND date = ?',
      date,
    );
    if ((existing?.n ?? 0) > 0) return;
    for (const r of rows) {
      await db.runAsync(
        `INSERT OR IGNORE INTO activity_snapshots (date, activity_id, category, key, title_ar, title_en, target)
         VALUES (?,?,?,?,?,?,?)`,
        r.date,
        r.activityId,
        r.category,
        r.key,
        r.titleAr,
        r.titleEn,
        r.target,
      );
    }
  });
}

/* ----------------------------- reading sessions ------------------------------ */
/* Stage 3 §5: one session shape for every content type, so the Today dashboard and
   the analytics read a single table instead of three different mechanisms. */

function mapSession(r: Row): ReadingSession {
  return {
    id: String(r.id),
    contentType: String(r.content_type) as ReadingSession['contentType'],
    contentRef: String(r.content_ref),
    startRef: String(r.start_ref),
    endRef: String(r.end_ref),
    startedAt: String(r.started_at),
    completedAt: r.completed_at == null ? null : String(r.completed_at),
    durationSeconds: Number(r.duration_seconds ?? 0),
    targetValue: Number(r.target_value ?? 0),
    achievedValue: Number(r.achieved_value ?? 0),
    status: String(r.status) as ReadingSession['status'],
    notes: r.notes == null ? null : String(r.notes),
  };
}

export async function insertReadingSession(session: ReadingSession): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO reading_sessions
        (id, content_type, content_ref, start_ref, end_ref, started_at, completed_at, duration_seconds, target_value, achieved_value, status, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      session.id,
      session.contentType,
      session.contentRef,
      session.startRef,
      session.endRef,
      session.startedAt,
      session.completedAt,
      session.durationSeconds,
      session.targetValue,
      session.achievedValue,
      session.status,
      session.notes,
    );
    bumpAnalyticsVersion();
  });
}

export async function updateReadingSession(session: ReadingSession): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `UPDATE reading_sessions
          SET content_ref = ?, start_ref = ?, end_ref = ?, completed_at = ?, duration_seconds = ?,
              target_value = ?, achieved_value = ?, status = ?, notes = ?
        WHERE id = ?`,
      session.contentRef,
      session.startRef,
      session.endRef,
      session.completedAt,
      session.durationSeconds,
      session.targetValue,
      session.achievedValue,
      session.status,
      session.notes,
      session.id,
    );
    bumpAnalyticsVersion();
  });
}

export async function listReadingSessions(contentType: ReadingSession['contentType'], from: string, to: string): Promise<ReadingSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(SQL_SESSIONS_RANGE, contentType, from, to);
  return rows.map(mapSession);
}

/** The newest unfinished session, used to resume instead of opening a duplicate. */
export async function findOpenReadingSession(contentType: ReadingSession['contentType']): Promise<ReadingSession | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>(
    `SELECT * FROM reading_sessions WHERE deleted_at IS NULL AND content_type = ? AND status IN ('open','paused') ORDER BY started_at DESC LIMIT 1`,
    contentType,
  );
  return row ? mapSession(row) : null;
}

export async function deleteReadingSession(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM reading_sessions WHERE id = ?', id);
    bumpAnalyticsVersion();
  });
}

/* --------------------------- memorization reviews ---------------------------- */

function mapReview(r: Row): MemorizationReview {
  return {
    id: String(r.id),
    memorizationId: String(r.memorization_id),
    scheduledAt: String(r.scheduled_at),
    completedAt: r.completed_at == null ? null : String(r.completed_at),
    quality: r.quality == null ? null : Number(r.quality),
    notes: r.notes == null ? null : String(r.notes),
  };
}

export async function insertMemorizationReview(review: MemorizationReview): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO memorization_reviews (id, memorization_id, scheduled_at, completed_at, quality, notes) VALUES (?,?,?,?,?,?)',
      review.id,
      review.memorizationId,
      review.scheduledAt,
      review.completedAt,
      review.quality,
      review.notes,
    );
  });
}

export async function listMemorizationReviews(memorizationId: string): Promise<MemorizationReview[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM memorization_reviews WHERE deleted_at IS NULL AND memorization_id = ? ORDER BY scheduled_at DESC',
    memorizationId,
  );
  return rows.map(mapReview);
}

export async function reviewsDue(from: string, to: string): Promise<MemorizationReview[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM memorization_reviews WHERE deleted_at IS NULL AND completed_at IS NULL AND scheduled_at >= ? AND scheduled_at <= ? ORDER BY scheduled_at ASC',
    from,
    to,
  );
  return rows.map(mapReview);
}

/** Every review scheduled in the window, completed or not (analytics, Stage 3 §7). */
export async function reviewsBetween(from: string, to: string): Promise<MemorizationReview[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(SQL_REVIEWS_RANGE, from, to);
  return rows.map(mapReview);
}

export async function completeMemorizationReview(id: string, completedAt: string, quality: number | null, notes: string | null): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE memorization_reviews SET completed_at = ?, quality = ?, notes = ? WHERE id = ?', completedAt, quality, notes, id);
    bumpAnalyticsVersion();
  });
}

/* ---------------------------- hadith / tafsir reads -------------------------- */

export async function insertHadithRead(rec: HadithRead): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('INSERT INTO hadith_reads (id, hadith_id, read_at, notes) VALUES (?,?,?,?)', rec.id, rec.hadithId, rec.readAt, rec.notes);
    bumpAnalyticsVersion();
  });
}

export async function listHadithReads(from: string, to: string): Promise<HadithRead[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(SQL_HADITH_READS_RANGE, from, to);
  return rows.map((r) => ({
    id: String(r.id),
    hadithId: String(r.hadith_id),
    readAt: String(r.read_at),
    notes: r.notes == null ? null : String(r.notes),
  }));
}

export async function insertTafsirRead(rec: TafsirRead): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO tafsir_reads (id, tafsir_id, read_at, duration_seconds, notes) VALUES (?,?,?,?,?)',
      rec.id,
      rec.tafsirId,
      rec.readAt,
      rec.durationSeconds,
      rec.notes,
    );
    bumpAnalyticsVersion();
  });
}

export async function listTafsirReads(from: string, to: string): Promise<TafsirRead[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(SQL_TAFSIR_READS_RANGE, from, to);
  return rows.map((r) => ({
    id: String(r.id),
    tafsirId: String(r.tafsir_id),
    readAt: String(r.read_at),
    durationSeconds: Number(r.duration_seconds ?? 0),
    notes: r.notes == null ? null : String(r.notes),
  }));
}

/* --------------------------- bookmark collections --------------------------- */

export async function listCollections(): Promise<BookmarkCollection[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM bookmark_collections WHERE deleted_at IS NULL ORDER BY created_at ASC');
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), createdAt: String(r.created_at) }));
}

export async function insertCollection(c: BookmarkCollection): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('INSERT INTO bookmark_collections (id, name, created_at) VALUES (?,?,?)', c.id, c.name, c.createdAt);
  });
}

export async function deleteCollection(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE bookmarks SET collection_id = NULL WHERE collection_id = ?', id);
    await db.runAsync('DELETE FROM bookmark_collections WHERE id = ?', id);
  });
}

export async function setBookmarkCollection(id: string, collectionId: string | null): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE bookmarks SET collection_id = ? WHERE id = ?', collectionId, id);
  });
}

export async function rescheduleMemorizationReview(id: string, scheduledAt: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE memorization_reviews SET scheduled_at = ? WHERE id = ?', scheduledAt, id);
    bumpAnalyticsVersion();
  });
}

export async function deleteMemorizationReview(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM memorization_reviews WHERE id = ?', id);
    bumpAnalyticsVersion();
  });
}

/* ------------------------------ Stage 4: habits ------------------------------ */

function mapCategory(r: Row): HabitCategory {
  return {
    id: String(r.id),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    descAr: r.desc_ar == null ? null : String(r.desc_ar),
    descEn: r.desc_en == null ? null : String(r.desc_en),
    icon: r.icon == null ? null : String(r.icon),
    color: r.color == null ? null : String(r.color),
    sortOrder: Number(r.sort_order),
    createdAt: String(r.created_at),
  };
}

export async function listHabitCategories(): Promise<HabitCategory[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM habit_categories WHERE deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC');
  return rows.map(mapCategory);
}

export async function insertHabitCategory(c: HabitCategory): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO habit_categories (id, name_ar, name_en, desc_ar, desc_en, icon, color, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      c.id,
      c.nameAr,
      c.nameEn,
      c.descAr,
      c.descEn,
      c.icon,
      c.color,
      c.sortOrder,
      c.createdAt,
    );
  });
}

export async function updateHabitCategory(c: HabitCategory): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'UPDATE habit_categories SET name_ar=?, name_en=?, desc_ar=?, desc_en=?, icon=?, color=?, sort_order=? WHERE id=?',
      c.nameAr,
      c.nameEn,
      c.descAr,
      c.descEn,
      c.icon,
      c.color,
      c.sortOrder,
      c.id,
    );
  });
}

export async function deleteHabitCategory(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM habit_categories WHERE id = ?', id);
  });
}

function mapHistory(r: Row): ScheduleHistoryEntry {
  return {
    id: String(r.id),
    activityId: String(r.activity_id),
    scheduleConfig: r.schedule_config == null ? null : String(r.schedule_config),
    targetValue: Number(r.target_value),
    targetPeriod: (r.target_period == null ? 'day' : String(r.target_period)) as TargetPeriod,
    effectiveFrom: String(r.effective_from),
    effectiveUntil: r.effective_until == null ? null : String(r.effective_until),
  };
}

export async function listScheduleHistory(activityId: string): Promise<ScheduleHistoryEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM habit_schedule_history WHERE deleted_at IS NULL AND activity_id = ? ORDER BY effective_from ASC',
    activityId,
  );
  return rows.map(mapHistory);
}

export async function listAllScheduleHistory(): Promise<ScheduleHistoryEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM habit_schedule_history WHERE deleted_at IS NULL ORDER BY effective_from ASC');
  return rows.map(mapHistory);
}

/**
 * Record a schedule/target change. The previous entry is closed the day before
 * the new one starts, so each day is read with the schedule it actually had.
 */
export async function recordScheduleChange(entry: ScheduleHistoryEntry): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `UPDATE habit_schedule_history SET effective_until = ?
         WHERE activity_id = ? AND effective_until IS NULL AND effective_from < ?`,
        entry.effectiveFrom,
        entry.activityId,
        entry.effectiveFrom,
      );
      await db.runAsync(
        'INSERT INTO habit_schedule_history (id, activity_id, schedule_config, target_value, target_period, effective_from, effective_until) VALUES (?,?,?,?,?,?,?)',
        entry.id,
        entry.activityId,
        entry.scheduleConfig,
        entry.targetValue,
        entry.targetPeriod,
        entry.effectiveFrom,
        entry.effectiveUntil,
      );
    });
    bumpAnalyticsVersion();
  });
}

/* ------------------------------ Stage 4: routines ---------------------------- */

function mapRoutine(r: Row): Routine {
  return {
    id: String(r.id),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    descAr: r.desc_ar == null ? null : String(r.desc_ar),
    descEn: r.desc_en == null ? null : String(r.desc_en),
    icon: r.icon == null ? null : String(r.icon),
    preferredTime: r.preferred_time == null ? null : String(r.preferred_time),
    reminderTime: r.reminder_time == null ? null : String(r.reminder_time),
    activeDays: r.active_days == null ? null : String(r.active_days),
    enabled: bool(r.enabled),
    sortOrder: Number(r.sort_order),
    createdAt: String(r.created_at),
  };
}

export async function listRoutines(): Promise<Routine[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM routines WHERE deleted_at IS NULL ORDER BY sort_order ASC, created_at ASC');
  return rows.map(mapRoutine);
}

export async function insertRoutine(r: Routine): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO routines (id, name_ar, name_en, desc_ar, desc_en, icon, preferred_time, reminder_time, active_days, enabled, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      r.id,
      r.nameAr,
      r.nameEn,
      r.descAr,
      r.descEn,
      r.icon,
      r.preferredTime,
      r.reminderTime,
      r.activeDays,
      r.enabled ? 1 : 0,
      r.sortOrder,
      r.createdAt,
    );
  });
}

export async function updateRoutine(r: Routine): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'UPDATE routines SET name_ar=?, name_en=?, desc_ar=?, desc_en=?, icon=?, preferred_time=?, reminder_time=?, active_days=?, enabled=?, sort_order=? WHERE id=?',
      r.nameAr,
      r.nameEn,
      r.descAr,
      r.descEn,
      r.icon,
      r.preferredTime,
      r.reminderTime,
      r.activeDays,
      r.enabled ? 1 : 0,
      r.sortOrder,
      r.id,
    );
  });
}

export async function deleteRoutine(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM routine_steps WHERE routine_id = ?', id);
      await db.runAsync('DELETE FROM routines WHERE id = ?', id);
    });
  });
}

export async function listRoutineSteps(routineId: string): Promise<RoutineStep[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM routine_steps WHERE deleted_at IS NULL AND routine_id = ? ORDER BY sort_order ASC',
    routineId,
  );
  return rows.map((r) => ({
    id: String(r.id),
    routineId: String(r.routine_id),
    activityId: String(r.activity_id),
    sortOrder: Number(r.sort_order),
  }));
}

export async function listAllRoutineSteps(): Promise<RoutineStep[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM routine_steps WHERE deleted_at IS NULL ORDER BY routine_id ASC, sort_order ASC');
  return rows.map((r) => ({
    id: String(r.id),
    routineId: String(r.routine_id),
    activityId: String(r.activity_id),
    sortOrder: Number(r.sort_order),
  }));
}

export async function saveRoutineSteps(routineId: string, steps: RoutineStep[]): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      const desired = new Set(steps.map((step) => step.activityId));
      const current = await db.getAllAsync<{ id: string; activity_id: string }>(
        'SELECT id, activity_id FROM routine_steps WHERE deleted_at IS NULL AND routine_id = ?', routineId,
      );
      for (const step of current) if (!desired.has(step.activity_id)) {
        await db.runAsync('DELETE FROM routine_steps WHERE id = ?', step.id);
      }
      for (const step of steps) {
        await db.runAsync(
          `INSERT INTO routine_steps (id, routine_id, activity_id, sort_order) VALUES (?,?,?,?)
           ON CONFLICT(routine_id, activity_id) DO UPDATE SET sort_order = excluded.sort_order`,
          naturalId('routine_steps', routineId, step.activityId),
          routineId,
          step.activityId,
          step.sortOrder,
        );
      }
    });
  });
}

export async function routineRecordsBetween(from: string, to: string): Promise<RoutineRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM routine_records WHERE deleted_at IS NULL AND date >= ? AND date <= ? ORDER BY date DESC',
    from,
    to,
  );
  return rows.map((r) => ({
    id: String(r.id),
    routineId: String(r.routine_id),
    date: String(r.date),
    status: String(r.status) as RoutineRecord['status'],
    notes: r.notes == null ? null : String(r.notes),
    completedAt: r.completed_at == null ? null : String(r.completed_at),
  }));
}

export async function upsertRoutineRecord(rec: RoutineRecord): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO routine_records (id, routine_id, date, status, notes, completed_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(routine_id, date) DO UPDATE SET status = excluded.status, notes = excluded.notes, completed_at = excluded.completed_at`,
      naturalId('routine_records', rec.routineId, rec.date),
      rec.routineId,
      rec.date,
      rec.status,
      rec.notes,
      rec.completedAt,
    );
    bumpAnalyticsVersion();
  });
}

/* --------------------------- Stage 4: Islamic events ------------------------- */

function mapEvent(r: Row): IslamicEvent {
  return {
    id: String(r.id),
    titleAr: String(r.title_ar),
    titleEn: String(r.title_en),
    hijriMonth: Number(r.hijri_month),
    hijriDay: Number(r.hijri_day),
    eventType: String(r.event_type),
    source: String(r.source),
    confirmation: (r.confirmation == null ? 'calculated' : String(r.confirmation)) as IslamicEvent['confirmation'],
    createdAt: String(r.created_at),
  };
}

export async function listIslamicEvents(): Promise<IslamicEvent[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM islamic_events WHERE deleted_at IS NULL ORDER BY hijri_month ASC, hijri_day ASC');
  return rows.map(mapEvent);
}

export async function insertIslamicEvent(e: IslamicEvent): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO islamic_events (id, title_ar, title_en, hijri_month, hijri_day, event_type, source, confirmation, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      e.id,
      e.titleAr,
      e.titleEn,
      e.hijriMonth,
      e.hijriDay,
      e.eventType,
      e.source,
      e.confirmation,
      e.createdAt,
    );
  });
}

/* ------------------------- Stage 5: user occasions -------------------------- */

export type UserOccasion = {
  id: string;
  titleAr: string;
  titleEn: string;
  hijriMonth: number;
  hijriDay: number;
  note: string | null;
  confirmation: 'calculated' | 'confirmed';
  createdAt: string;
};

function mapUserOccasion(r: Row): UserOccasion {
  return {
    id: String(r.id),
    titleAr: String(r.title_ar),
    titleEn: String(r.title_en),
    hijriMonth: Number(r.hijri_month),
    hijriDay: Number(r.hijri_day),
    note: r.note == null ? null : String(r.note),
    confirmation: (r.confirmation === 'confirmed' ? 'confirmed' : 'calculated') as UserOccasion['confirmation'],
    createdAt: String(r.created_at),
  };
}

export async function listUserOccasions(): Promise<UserOccasion[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM user_occasions WHERE deleted_at IS NULL ORDER BY hijri_month ASC, hijri_day ASC');
  return rows.map(mapUserOccasion);
}

export async function insertUserOccasion(o: UserOccasion): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO user_occasions (id, title_ar, title_en, hijri_month, hijri_day, note, confirmation, created_at) VALUES (?,?,?,?,?,?,?,?)',
      o.id,
      o.titleAr,
      o.titleEn,
      o.hijriMonth,
      o.hijriDay,
      o.note,
      o.confirmation,
      o.createdAt,
    );
  });
}

/** Only the user can turn a calculated occasion into a confirmed one. */
export async function setUserOccasionConfirmation(id: string, confirmation: 'calculated' | 'confirmed'): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('UPDATE user_occasions SET confirmation = ? WHERE id = ?', confirmation, id);
  });
}

export async function deleteUserOccasion(id: string): Promise<void> {
  return serializeLocalWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM user_occasions WHERE id = ?', id);
  });
}
