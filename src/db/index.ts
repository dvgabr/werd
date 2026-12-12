import * as SQLite from 'expo-sqlite';
import { MIGRATIONS } from './schema';
import { resetStatements } from './tables';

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

/**
 * Empties every table the app owns. The list comes from the schema itself
 * (`sqlite_master`), so a table added by a future migration is erased too
 * instead of surviving a "delete everything" the user asked for.
 */
export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_expo%'",
  );
  const statements = resetStatements(rows.map((r) => r.name));
  await db.withTransactionAsync(async () => {
    for (const sql of statements) await db.execAsync(sql);
  });
}
