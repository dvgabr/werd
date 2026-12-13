import { USER_TABLES, type UserTable } from '../db/tables';

export type SyncRow = Record<string, unknown>;

/** Explicit wire schema; never use a payload to choose SQL identifiers. */
const columns: Record<UserTable, readonly string[]> = {
  settings: ['key', 'value'],
  activities: ['id', 'key', 'category', 'title_ar', 'title_en', 'desc_ar', 'desc_en', 'tracking', 'target', 'unit_ar', 'unit_en', 'frequency', 'days', 'icon', 'sort_order', 'enabled', 'archived', 'created_at', 'category_id', 'color', 'verification', 'schedule_config', 'checklist', 'start_date', 'end_date', 'paused', 'target_period'],
  daily_records: ['id', 'activity_id', 'date', 'value', 'target', 'completed', 'completed_at', 'notes'],
  prayer_records: ['id', 'prayer', 'date', 'scheduled', 'actual', 'status', 'congregation', 'notes'],
  quran_records: ['id', 'date', 'surah', 'ayah_start', 'ayah_end', 'pages', 'minutes', 'kind', 'notes'],
  dhikr_sessions: ['id', 'dhikr_id', 'date', 'count', 'target', 'completed_at'],
  fasting_records: ['id', 'date', 'type', 'planned', 'completed', 'notes', 'status', 'started_at', 'ended_at'],
  reminders: ['id', 'activity_id', 'time', 'days', 'enabled', 'kind', 'routine_id', 'offset_days'],
  bookmarks: ['id', 'content_type', 'reference', 'notes', 'created_at', 'collection_id'],
  memorization: ['id', 'surah', 'ayah_start', 'ayah_end', 'kind', 'quality', 'last_review', 'next_review', 'created_at', 'notes', 'difficulty', 'duration_minutes', 'type'],
  activity_snapshots: ['date', 'activity_id', 'category', 'key', 'title_ar', 'title_en', 'target'],
  custom_dhikr: ['id', 'text', 'target', 'created_at'],
  reading_sessions: ['id', 'content_type', 'content_ref', 'start_ref', 'end_ref', 'started_at', 'completed_at', 'duration_seconds', 'target_value', 'achieved_value', 'status', 'notes'],
  memorization_reviews: ['id', 'memorization_id', 'scheduled_at', 'completed_at', 'quality', 'notes'],
  hadith_reads: ['id', 'hadith_id', 'read_at', 'notes'],
  tafsir_reads: ['id', 'tafsir_id', 'read_at', 'duration_seconds', 'notes'],
  bookmark_collections: ['id', 'name', 'created_at'],
  habit_categories: ['id', 'name_ar', 'name_en', 'desc_ar', 'desc_en', 'icon', 'color', 'sort_order', 'created_at'],
  habit_schedule_history: ['id', 'activity_id', 'schedule_config', 'target_value', 'target_period', 'effective_from', 'effective_until'],
  routines: ['id', 'name_ar', 'name_en', 'desc_ar', 'desc_en', 'icon', 'preferred_time', 'reminder_time', 'active_days', 'enabled', 'sort_order', 'created_at'],
  routine_steps: ['id', 'routine_id', 'activity_id', 'sort_order'],
  routine_records: ['id', 'routine_id', 'date', 'status', 'notes', 'completed_at'],
  islamic_events: ['id', 'title_ar', 'title_en', 'hijri_month', 'hijri_day', 'event_type', 'source', 'confirmation', 'created_at', 'note', 'user_created'],
  user_occasions: ['id', 'title_ar', 'title_en', 'hijri_month', 'hijri_day', 'note', 'confirmation', 'created_at'],
};

export function isUserTable(table: string): table is UserTable {
  return (USER_TABLES as readonly string[]).includes(table);
}

export function syncColumns(table: UserTable): readonly string[] {
  return [...columns[table], 'updated_at', 'deleted_at', 'rev'];
}

export function syncKeys(table: UserTable): readonly string[] {
  if (table === 'settings') return ['key'];
  if (table === 'activity_snapshots') return ['date', 'activity_id'];
  return ['id'];
}

export function entityIdOf(table: UserTable, row: SyncRow): string | null {
  const key = syncKeys(table).map((column) => row[column]);
  if (!key.every((value): value is string => typeof value === 'string' && value.length > 0)) return null;
  return key.length === 1 ? key[0] : JSON.stringify(key);
}

export function entityKeyValues(table: UserTable, id: string): string[] {
  if (syncKeys(table).length === 1 && id) return [id];
  let key: unknown;
  try { key = JSON.parse(id); } catch { /* validated below */ }
  if (!Array.isArray(key) || key.length !== syncKeys(table).length || !key.every((value) => typeof value === 'string' && value.length > 0)) {
    throw new Error(`Invalid sync key for ${table}`);
  }
  return key;
}

// Device bookkeeping is never pushed, applied, or allowed to feed the outbox.
export const DEVICE_SETTINGS = [
  'syncCursor', 'syncLastAt', 'syncLastError', 'snapshotThrough', 'tzOffsetMinutes',
  'notifAsked', 'notifScheduledCount', 'notifLastRun', 'backupLastAt', 'backupLastError',
] as const;
const localSettings = new Set<string>(DEVICE_SETTINGS);
export function isDeviceSetting(key: string): boolean { return localSettings.has(key); }

/** Use explicit columns and ignore unknown fields, including server metadata. */
export function pickSyncRow(table: UserTable, row: SyncRow): SyncRow {
  return Object.fromEntries(syncColumns(table).filter((column) => Object.hasOwn(row, column)).map((column) => [column, row[column]]));
}
