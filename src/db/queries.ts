/**
 * SQL that more than one place needs. They live here so the tests can run the
 * exact statements the app runs (see tests/repositories.test.ts).
 *
 * Range queries take day keys and turn them into full timestamp bounds inside the
 * statement: `read_at >= '2026-12-01T00:00:00'`. Comparing a stored ISO timestamp
 * with a bare day key would silently drop everything recorded on the last day of
 * the range, and wrapping the column in `substr()` (the earlier form) made SQLite
 * scan the whole table instead of using the index on the timestamp column.
 */
export const SQL_HADITH_READS_RANGE =
  'SELECT * FROM hadith_reads WHERE deleted_at IS NULL AND read_at >= ? || \'T00:00:00\' AND read_at <= ? || \'T23:59:59.999Z\' ORDER BY read_at DESC';

export const SQL_TAFSIR_READS_RANGE =
  'SELECT * FROM tafsir_reads WHERE deleted_at IS NULL AND read_at >= ? || \'T00:00:00\' AND read_at <= ? || \'T23:59:59.999Z\' ORDER BY read_at DESC';

export const SQL_REVIEWS_RANGE =
  'SELECT * FROM memorization_reviews WHERE deleted_at IS NULL AND scheduled_at >= ? || \'T00:00:00\' AND scheduled_at <= ? || \'T23:59:59.999Z\' ORDER BY scheduled_at ASC';

export const SQL_SESSIONS_RANGE =
  'SELECT * FROM reading_sessions WHERE deleted_at IS NULL AND content_type = ? AND started_at >= ? || \'T00:00:00\' AND started_at <= ? || \'T23:59:59.999Z\' ORDER BY started_at DESC';
