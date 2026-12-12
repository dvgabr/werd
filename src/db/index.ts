import * as SQLite from 'expo-sqlite';
import { MIGRATIONS } from './schema';

const DB_NAME = 'ward.db';
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    // Statements run one by one: a column that already exists (a half-applied
    // migration, or a database created by a build in between) must not block the
    // rest of the migration or leave the app unable to write.
    for (const sql of migration.statements) {
      try {
        await db.execAsync(sql);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/duplicate column name|already exists/i.test(message)) continue;
        throw e;
      }
    }
    await db.execAsync(`PRAGMA user_version = ${migration.version}`);
  }
}

async function openWithRetry(): Promise<SQLite.SQLiteDatabase> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await db.execAsync('PRAGMA foreign_keys = ON;');
      await migrate(db);
      return db;
    } catch (e) {
      lastError = e;
      // On web the OPFS access handle can still be held by the previous page
      // during a reload; a short wait lets the browser release it.
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastError;
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openWithRetry().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  const tables = ['daily_records', 'prayer_records', 'quran_records', 'dhikr_sessions', 'fasting_records', 'reminders', 'bookmarks', 'memorization', 'activities', 'settings'];
  await db.withTransactionAsync(async () => {
    for (const t of tables) await db.execAsync(`DELETE FROM ${t}`);
  });
}
