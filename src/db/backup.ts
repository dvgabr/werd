import { serializeSync } from '../sync/exclusive';
import { resumeCapture, restoreSyncCleanup, serializeLocalWrite, suspendCapture } from './sync-write';
import { canonicalizeNaturalIds } from './natural-keys';
import { getDb } from './index';
import { MIGRATIONS } from './schema';
import { USER_TABLES, type UserTable } from './tables';
import {
  buildBackup,
  parseBackup,
  restoreStatements,
  summarizeBackup,
  BackupError,
  type BackupFile,
  type BackupTables,
  type BackupSummary,
} from './backup-format';

export type { BackupFile, BackupSummary, BackupTable } from './backup-format';
export { BackupError, summarizeBackup } from './backup-format';

export const CURRENT_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/** The live column list per table, read from SQLite itself. */
export async function allowedColumns(): Promise<Record<string, string[]>> {
  const db = await getDb();
  const out: Record<string, string[]> = {};
  for (const table of USER_TABLES) {
    const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    out[table] = rows.map((r) => r.name);
  }
  return out;
}

/**
 * Everything the user made, and nothing of the bundled content. Every table in
 * USER_TABLES is read: a table that is in the schema but not in that list fails
 * tests/backup.test.ts before it can be shipped.
 */
export async function exportBackup(currentSettings?: Record<string, unknown>): Promise<BackupFile> {
  const db = await getDb();
  const tables: BackupTables = {};
  for (const table of USER_TABLES) {
    tables[table] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table}`);
  }
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return buildBackup({
    tables,
    schemaVersion: row?.user_version ?? CURRENT_SCHEMA_VERSION,
    settingsOverride: currentSettings,
  });
}

/**
 * Reads a file and validates it against the live schema without writing
 * anything. The screen shows what the file holds before the user decides.
 */
export async function readBackup(text: string): Promise<{ file: BackupFile; summary: BackupSummary }> {
  const file = parseBackup(text, {
    allowedColumns: await allowedColumns(),
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  });
  return { file, summary: summarizeBackup(file) };
}

/**
 * Replaces all local data with the backup. The whole write is one transaction and
 * it re-counts every table before committing, so a partial restore can never be
 * left behind: it either lands completely or the database is untouched.
 */
export async function restoreBackup(data: BackupFile): Promise<Record<string, number>> {
  return serializeSync(() => serializeLocalWrite(() => restoreBackupLocal(data)));
}

async function restoreBackupLocal(data: BackupFile): Promise<Record<string, number>> {
  const db = await getDb();
  const allowed = await allowedColumns();
  const statements = restoreStatements(data, allowed);
  const restored: Record<string, number> = {};
  for (const table of USER_TABLES) restored[table] = data.tables[table]?.length ?? 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(suspendCapture);
    for (const { sql, params } of statements) {
      await db.runAsync(sql, ...(params as never[]));
    }
    for (const table of USER_TABLES) {
      const expected = data.tables[table]?.length ?? 0;
      const got = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
      if ((got?.n ?? 0) !== expected) throw new BackupError('COUNT_MISMATCH', table);
    }
    for (const sql of restoreSyncCleanup) await db.runAsync(sql);
    for (const sql of canonicalizeNaturalIds) await db.execAsync(sql);
    await db.runAsync(resumeCapture);
  });

  return restored;
}

export type { UserTable };

/** Row counts per table, for the "what will be replaced" summary. */
export async function countRows(): Promise<Record<string, number>> {
  const db = await getDb();
  const out: Record<string, number> = {};
  for (const table of USER_TABLES) {
    const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
    out[table] = row?.n ?? 0;
  }
  return out;
}

export function totalRows(counts: Record<string, number>): number {
  return Object.values(counts).reduce((sum, n) => sum + n, 0);
}
