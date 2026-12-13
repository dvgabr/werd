/**
 * The user's own tables, in dependency order: a table always comes after the
 * tables its rows point at. Backup, restore and "erase everything" all read this
 * one list, so a table can never be added to the schema and forgotten by the
 * backup again (see tests/backup.test.ts, which fails when the list and the
 * migrations disagree).
 *
 * Content itself (Quran, hadith, tafsir) is bundled JSON and is deliberately not
 * here: a backup carries what the user did, never the shared dataset.
 */
export const USER_TABLES = [
  'settings',
  'activities',
  'activity_snapshots',
  'habit_categories',
  'habit_schedule_history',
  'routines',
  'routine_steps',
  'routine_records',
  'daily_records',
  'prayer_records',
  'quran_records',
  'dhikr_sessions',
  'custom_dhikr',
  'fasting_records',
  'reminders',
  'bookmark_collections',
  'bookmarks',
  'memorization',
  'memorization_reviews',
  'reading_sessions',
  'hadith_reads',
  'tafsir_reads',
  'islamic_events',
  'user_occasions',
] as const;

export type UserTable = (typeof USER_TABLES)[number];

/**
 * Tables that belong to the app's machinery rather than to the user's record.
 * They are never part of a backup (a queue of pending uploads is not something to
 * restore onto another device) but they are still emptied by "delete everything".
 */
export const NOT_BACKED_UP = ['sync_ops', 'sync_conflicts', 'sync_capture_guard', 'sync_pull_state', 'sync_row_version', 'sync_owner'] as const;

/** Tables in the order rows must be deleted (children first). */
export const USER_TABLES_DELETE_ORDER = [...USER_TABLES].reverse();

/**
 * The statements that empty the database. Built from the tables SQLite actually
 * has, so a table added by a later migration is erased as well; the ordered list
 * only decides the order, which matters while foreign keys are enforced.
 */
export function resetStatements(presentTables: string[]): string[] {
  const present = new Set(presentTables);
  const ordered = USER_TABLES_DELETE_ORDER.filter((t) => present.has(t));
  const extra = [...present].filter((t) => !USER_TABLES.includes(t as never)).sort();
  return [...ordered, ...extra].map((t) => `DELETE FROM ${t}`);
}
