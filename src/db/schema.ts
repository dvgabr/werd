import { canonicalizeNaturalIds } from './natural-keys';
import { captureMigrations } from './sync-write';

export type Migration = { version: number; statements: string[] };

/**
 * Versioned migrations. PRAGMA user_version tracks the applied version.
 * Never edit a shipped migration: append a new one.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY NOT NULL,
        key TEXT UNIQUE,
        category TEXT NOT NULL,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        desc_ar TEXT,
        desc_en TEXT,
        tracking TEXT NOT NULL,
        target REAL NOT NULL DEFAULT 1,
        unit_ar TEXT,
        unit_en TEXT,
        frequency TEXT NOT NULL DEFAULT 'daily',
        days TEXT,
        icon TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS daily_records (
        id TEXT PRIMARY KEY NOT NULL,
        activity_id TEXT NOT NULL,
        date TEXT NOT NULL,
        value REAL NOT NULL DEFAULT 0,
        target REAL NOT NULL DEFAULT 1,
        completed INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT,
        notes TEXT,
        UNIQUE(activity_id, date)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_records(date);`,
      `CREATE TABLE IF NOT EXISTS prayer_records (
        id TEXT PRIMARY KEY NOT NULL,
        prayer TEXT NOT NULL,
        date TEXT NOT NULL,
        scheduled TEXT,
        actual TEXT,
        status TEXT NOT NULL DEFAULT 'none',
        congregation INTEGER,
        notes TEXT,
        UNIQUE(prayer, date)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_prayer_date ON prayer_records(date);`,
      `CREATE TABLE IF NOT EXISTS quran_records (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        surah INTEGER NOT NULL,
        ayah_start INTEGER NOT NULL,
        ayah_end INTEGER NOT NULL,
        pages REAL NOT NULL DEFAULT 0,
        minutes INTEGER NOT NULL DEFAULT 0,
        kind TEXT NOT NULL DEFAULT 'reading',
        notes TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_quran_date ON quran_records(date);`,
      `CREATE TABLE IF NOT EXISTS dhikr_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        dhikr_id TEXT NOT NULL,
        date TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        target INTEGER NOT NULL DEFAULT 1,
        completed_at TEXT,
        UNIQUE(dhikr_id, date)
      );`,
      `CREATE TABLE IF NOT EXISTS fasting_records (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        planned INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        notes TEXT
      );`,
      `CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY NOT NULL,
        activity_id TEXT NOT NULL,
        time TEXT NOT NULL,
        days TEXT,
        enabled INTEGER NOT NULL DEFAULT 1
      );`,
      `CREATE TABLE IF NOT EXISTS bookmarks (
        id TEXT PRIMARY KEY NOT NULL,
        content_type TEXT NOT NULL,
        reference TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS memorization (
        id TEXT PRIMARY KEY NOT NULL,
        surah INTEGER NOT NULL,
        ayah_start INTEGER NOT NULL,
        ayah_end INTEGER NOT NULL,
        kind TEXT NOT NULL DEFAULT 'new',
        quality INTEGER,
        last_review TEXT,
        next_review TEXT,
        created_at TEXT NOT NULL
      );`,
    ],
  },
  {
    version: 2,
    statements: [
      `CREATE TABLE IF NOT EXISTS activity_snapshots (
        date TEXT NOT NULL,
        activity_id TEXT NOT NULL,
        category TEXT NOT NULL,
        key TEXT,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        target REAL NOT NULL,
        PRIMARY KEY (date, activity_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_snapshot_date ON activity_snapshots(date);`,
    ],
  },
  {
    version: 3,
    statements: [
      `CREATE TABLE IF NOT EXISTS custom_dhikr (
        id TEXT PRIMARY KEY NOT NULL,
        text TEXT NOT NULL,
        target INTEGER NOT NULL DEFAULT 33,
        created_at TEXT NOT NULL
      );`,
    ],
  },
  {
    // Stage 3: unified reading sessions plus per-content reading records.
    // Content itself stays in bundled JSON behind a provider, so these tables only
    // hold what the user did, never the Quran/Hadith/Tafsir text.
    version: 4,
    statements: [
      `CREATE TABLE IF NOT EXISTS reading_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        content_type TEXT NOT NULL,
        content_ref TEXT NOT NULL,
        start_ref TEXT NOT NULL,
        end_ref TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        target_value REAL NOT NULL DEFAULT 0,
        achieved_value REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'open',
        notes TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_session_type_start ON reading_sessions(content_type, started_at);`,
      `CREATE INDEX IF NOT EXISTS idx_session_status ON reading_sessions(status);`,
      `CREATE TABLE IF NOT EXISTS memorization_reviews (
        id TEXT PRIMARY KEY NOT NULL,
        memorization_id TEXT NOT NULL,
        scheduled_at TEXT NOT NULL,
        completed_at TEXT,
        quality INTEGER,
        notes TEXT,
        FOREIGN KEY (memorization_id) REFERENCES memorization(id) ON DELETE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_review_scheduled ON memorization_reviews(scheduled_at);`,
      `CREATE INDEX IF NOT EXISTS idx_review_memorization ON memorization_reviews(memorization_id);`,
      `CREATE TABLE IF NOT EXISTS hadith_reads (
        id TEXT PRIMARY KEY NOT NULL,
        hadith_id TEXT NOT NULL,
        read_at TEXT NOT NULL,
        notes TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_hadith_read_at ON hadith_reads(read_at);`,
      `CREATE TABLE IF NOT EXISTS tafsir_reads (
        id TEXT PRIMARY KEY NOT NULL,
        tafsir_id TEXT NOT NULL,
        read_at TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        notes TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_tafsir_read_at ON tafsir_reads(read_at);`,
      `CREATE TABLE IF NOT EXISTS bookmark_collections (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );`,
      `ALTER TABLE bookmarks ADD COLUMN collection_id TEXT;`,
      `CREATE INDEX IF NOT EXISTS idx_bookmark_type ON bookmarks(content_type, reference);`,
    ],
  },
  {
    // Stage 3 §2.2: a memorization session carries its own duration, difficulty
    // and notes. Added, never rewritten: existing rows keep working with nulls.
    version: 5,
    statements: [
      `ALTER TABLE memorization ADD COLUMN notes TEXT;`,
      `ALTER TABLE memorization ADD COLUMN difficulty TEXT;`,
      `ALTER TABLE memorization ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE memorization ADD COLUMN type TEXT NOT NULL DEFAULT 'new';`,
    ],
  },
  {
    // Stage 4: the habit engine extends the existing activities/daily_records
    // pair instead of duplicating it. New tables hold categories, the schedule
    // history that keeps old days interpreted as they were, routines, and the
    // Islamic calendar occasions.
    version: 6,
    statements: [
      `CREATE TABLE IF NOT EXISTS habit_categories (
        id TEXT PRIMARY KEY NOT NULL,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        desc_ar TEXT,
        desc_en TEXT,
        icon TEXT,
        color TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );`,
      `ALTER TABLE activities ADD COLUMN category_id TEXT;`,
      `ALTER TABLE activities ADD COLUMN color TEXT;`,
      `ALTER TABLE activities ADD COLUMN verification TEXT NOT NULL DEFAULT 'personal';`,
      `ALTER TABLE activities ADD COLUMN schedule_config TEXT;`,
      `ALTER TABLE activities ADD COLUMN checklist TEXT;`,
      `ALTER TABLE activities ADD COLUMN start_date TEXT;`,
      `ALTER TABLE activities ADD COLUMN end_date TEXT;`,
      `ALTER TABLE activities ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE activities ADD COLUMN target_period TEXT NOT NULL DEFAULT 'day';`,
      `ALTER TABLE activities ADD COLUMN updated_at TEXT;`,
      `CREATE TABLE IF NOT EXISTS habit_schedule_history (
        id TEXT PRIMARY KEY NOT NULL,
        activity_id TEXT NOT NULL,
        schedule_config TEXT,
        target_value REAL NOT NULL DEFAULT 1,
        target_period TEXT NOT NULL DEFAULT 'day',
        effective_from TEXT NOT NULL,
        effective_until TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_schedule_history_activity ON habit_schedule_history(activity_id, effective_from);`,
      `CREATE TABLE IF NOT EXISTS routines (
        id TEXT PRIMARY KEY NOT NULL,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        desc_ar TEXT,
        desc_en TEXT,
        icon TEXT,
        preferred_time TEXT,
        reminder_time TEXT,
        active_days TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS routine_steps (
        id TEXT PRIMARY KEY NOT NULL,
        routine_id TEXT NOT NULL,
        activity_id TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        UNIQUE(routine_id, activity_id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_routine_steps ON routine_steps(routine_id, sort_order);`,
      `CREATE TABLE IF NOT EXISTS routine_records (
        id TEXT PRIMARY KEY NOT NULL,
        routine_id TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        notes TEXT,
        completed_at TEXT,
        UNIQUE(routine_id, date)
      );`,
      `ALTER TABLE fasting_records ADD COLUMN status TEXT NOT NULL DEFAULT 'planned';`,
      `ALTER TABLE fasting_records ADD COLUMN started_at TEXT;`,
      `ALTER TABLE fasting_records ADD COLUMN ended_at TEXT;`,
      `CREATE INDEX IF NOT EXISTS idx_fasting_status ON fasting_records(status, date);`,
      `CREATE TABLE IF NOT EXISTS islamic_events (
        id TEXT PRIMARY KEY NOT NULL,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        hijri_month INTEGER NOT NULL,
        hijri_day INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        source TEXT NOT NULL,
        confirmation TEXT NOT NULL DEFAULT 'calculated',
        created_at TEXT NOT NULL
      );`,
      `ALTER TABLE reminders ADD COLUMN kind TEXT NOT NULL DEFAULT 'activity';`,
      `ALTER TABLE reminders ADD COLUMN routine_id TEXT;`,
      `ALTER TABLE reminders ADD COLUMN offset_days INTEGER NOT NULL DEFAULT 0;`,
    ],
  },
  {
    // Stage 5: each rawatib position becomes its own activity so it can be
    // tracked on its own. The old combined "rawatib" activity is archived, not
    // deleted: its records stay readable in history.
    version: 7,
    statements: [
      `CREATE TABLE IF NOT EXISTS user_occasions (
        id TEXT PRIMARY KEY NOT NULL,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        hijri_month INTEGER NOT NULL,
        hijri_day INTEGER NOT NULL,
        note TEXT,
        confirmation TEXT NOT NULL DEFAULT 'calculated',
        created_at TEXT NOT NULL
      );`,
      `ALTER TABLE islamic_events ADD COLUMN note TEXT;`,
      `ALTER TABLE islamic_events ADD COLUMN user_created INTEGER NOT NULL DEFAULT 0;`,
      `INSERT OR IGNORE INTO activities (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, frequency, sort_order, enabled, archived, created_at, verification) VALUES ('act_rawatib_fajr', 'rawatib_fajr', 'sunnah', 'راتبة الفجر', 'Rawatib of Fajr', 'ركعتان قبل فريضة الفجر', 'Two rakʿahs before Fajr', 'boolean', 1, 'daily', 10, 1, 0, '2026-12-11T00:00:00.000Z', 'sunnah_muakkadah');`,
      `INSERT OR IGNORE INTO activities (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, frequency, sort_order, enabled, archived, created_at, verification) VALUES ('act_rawatib_dhuhr_before', 'rawatib_dhuhr_before', 'sunnah', 'راتبة الظهر القبلية', 'Rawatib before Dhuhr', 'أربع ركعات قبل فريضة الظهر (أو ركعتان)', 'Four rakʿahs before Dhuhr (or two)', 'boolean', 1, 'daily', 10.1, 1, 0, '2026-12-11T00:00:00.000Z', 'sunnah');`,
      `INSERT OR IGNORE INTO activities (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, frequency, sort_order, enabled, archived, created_at, verification) VALUES ('act_rawatib_dhuhr_after', 'rawatib_dhuhr_after', 'sunnah', 'راتبة الظهر البعدية', 'Rawatib after Dhuhr', 'ركعتان بعد فريضة الظهر', 'Two rakʿahs after Dhuhr', 'boolean', 1, 'daily', 10.2, 1, 0, '2026-12-11T00:00:00.000Z', 'sunnah_muakkadah');`,
      `INSERT OR IGNORE INTO activities (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, frequency, sort_order, enabled, archived, created_at, verification) VALUES ('act_rawatib_maghrib_after', 'rawatib_maghrib_after', 'sunnah', 'راتبة المغرب', 'Rawatib of Maghrib', 'ركعتان بعد فريضة المغرب', 'Two rakʿahs after Maghrib', 'boolean', 1, 'daily', 10.3, 1, 0, '2026-12-11T00:00:00.000Z', 'sunnah_muakkadah');`,
      `INSERT OR IGNORE INTO activities (id, key, category, title_ar, title_en, desc_ar, desc_en, tracking, target, frequency, sort_order, enabled, archived, created_at, verification) VALUES ('act_rawatib_isha_after', 'rawatib_isha_after', 'sunnah', 'راتبة العشاء', 'Rawatib of Isha', 'ركعتان بعد فريضة العشاء', 'Two rakʿahs after Isha', 'boolean', 1, 'daily', 10.4, 1, 0, '2026-12-11T00:00:00.000Z', 'sunnah_muakkadah');`,
      `UPDATE activities SET archived = 1, enabled = 0 WHERE key = 'rawatib';`,
      // The one «morning and evening» counter became two, so an existing row keeps
      // its key, its records and its count, and only the title says which half it is.
      `UPDATE activities SET title_ar = 'أذكار الصباح', title_en = 'Morning adhkar' WHERE key = 'adhkar_morning';`,
    ],
  },
  {
    // Stage 6 Phase B: the columns cloud sync needs. Added, never rewritten:
    // existing rows keep working, and nothing is deleted. `deleted_at` is the
    // tombstone that stops a delete on one device from being undone by an older
    // copy elsewhere; `rev` counts writes so a conflict can be seen, not guessed.
    // `sync_ops` is the local outbox: a change is queued here after it is saved
    // locally, so the app works the same with no network at all.
    version: 8,
    statements: [
      `ALTER TABLE activity_snapshots ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE activity_snapshots ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE activity_snapshots ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE habit_categories ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE habit_categories ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE habit_categories ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE habit_schedule_history ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE habit_schedule_history ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE habit_schedule_history ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE routines ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE routines ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE routines ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE routine_steps ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE routine_steps ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE routine_steps ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE routine_records ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE routine_records ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE routine_records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE daily_records ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE daily_records ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE daily_records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE prayer_records ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE prayer_records ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE prayer_records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE quran_records ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE quran_records ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE quran_records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE dhikr_sessions ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE dhikr_sessions ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE dhikr_sessions ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE custom_dhikr ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE custom_dhikr ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE custom_dhikr ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE fasting_records ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE fasting_records ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE fasting_records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE reminders ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE reminders ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE reminders ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE bookmark_collections ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE bookmark_collections ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE bookmark_collections ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE bookmarks ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE bookmarks ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE bookmarks ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE memorization ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE memorization ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE memorization ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE memorization_reviews ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE memorization_reviews ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE memorization_reviews ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE reading_sessions ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE reading_sessions ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE reading_sessions ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE hadith_reads ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE hadith_reads ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE hadith_reads ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE tafsir_reads ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE tafsir_reads ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE tafsir_reads ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE islamic_events ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE islamic_events ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE islamic_events ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE user_occasions ADD COLUMN updated_at TEXT;`,
      `ALTER TABLE user_occasions ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE user_occasions ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `ALTER TABLE activities ADD COLUMN deleted_at TEXT;`,
      `ALTER TABLE activities ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;`,
      `CREATE INDEX IF NOT EXISTS idx_activities_updated ON activities(updated_at);`,
      `CREATE TABLE IF NOT EXISTS sync_ops (
        id TEXT PRIMARY KEY NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        op TEXT NOT NULL,
        payload TEXT,
        created_at TEXT NOT NULL,
        retry_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        last_error TEXT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sync_ops_status ON sync_ops(status, created_at);`,
      `CREATE INDEX IF NOT EXISTS idx_sync_ops_entity ON sync_ops(entity_type, entity_id);`,
    ],
  },
  {
    // Stage 6 Phase D: rows where the cloud and this device really disagree. They
    // are kept here, not resolved by a guess, until the user picks one.
    version: 9,
    statements: [
      `CREATE TABLE IF NOT EXISTS sync_conflicts (
        id TEXT PRIMARY KEY NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        local_json TEXT,
        remote_json TEXT,
        created_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_conflicts_entity ON sync_conflicts(entity_type, entity_id);`,
    ],
  },
  {
    version: 10,
    statements: [
      'ALTER TABLE settings ADD COLUMN updated_at TEXT',
      'ALTER TABLE settings ADD COLUMN deleted_at TEXT',
      'ALTER TABLE settings ADD COLUMN rev INTEGER NOT NULL DEFAULT 0',
      'CREATE TABLE IF NOT EXISTS sync_capture_guard (id INTEGER PRIMARY KEY CHECK (id = 1))',
      'CREATE TABLE IF NOT EXISTS sync_pull_state (user_id TEXT PRIMARY KEY NOT NULL, cursors TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sync_owner (id INTEGER PRIMARY KEY CHECK (id = 1), user_id TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sync_row_version (entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, version TEXT NOT NULL, PRIMARY KEY (entity_type, entity_id))',
      'ALTER TABLE sync_ops ADD COLUMN payload_format INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE sync_conflicts ADD COLUMN remote_version TEXT',
      ...canonicalizeNaturalIds,
      ...captureMigrations,
    ],
  },
];
