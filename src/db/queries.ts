/**
 * SQL that more than one place needs. They live here so the tests can run the
 * exact statements the app runs (see tests/repositories.test.ts).
 *
 * Range queries compare `substr(timestamp, 1, 10)` against a day key: the stored
 * values are full ISO timestamps, and comparing them directly with a day key
 * silently drops everything recorded on the last day of the range.
 */
export const SQL_HADITH_READS_RANGE =
  'SELECT * FROM hadith_reads WHERE substr(read_at, 1, 10) >= ? AND substr(read_at, 1, 10) <= ? ORDER BY read_at DESC';

export const SQL_TAFSIR_READS_RANGE =
  'SELECT * FROM tafsir_reads WHERE substr(read_at, 1, 10) >= ? AND substr(read_at, 1, 10) <= ? ORDER BY read_at DESC';

export const SQL_REVIEWS_RANGE =
  'SELECT * FROM memorization_reviews WHERE substr(scheduled_at, 1, 10) >= ? AND substr(scheduled_at, 1, 10) <= ? ORDER BY scheduled_at ASC';

export const SQL_SESSIONS_RANGE =
  'SELECT * FROM reading_sessions WHERE content_type = ? AND substr(started_at, 1, 10) >= ? AND substr(started_at, 1, 10) <= ? ORDER BY started_at DESC';
