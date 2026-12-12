import { getDb } from './index';

/** Tables included in a backup, in insert-safe order (settings/activities first). */
const TABLES = [
  'settings',
  'activities',
  'activity_snapshots',
  'daily_records',
  'prayer_records',
  'quran_records',
  'dhikr_sessions',
  'fasting_records',
  'reminders',
  'bookmarks',
  'memorization',
] as const;

export type BackupTable = (typeof TABLES)[number];
export type Backup = {
  app: 'ward';
  version: 1;
  createdAt: string;
  counts: Partial<Record<BackupTable, number>>;
  tables: Partial<Record<BackupTable, Record<string, unknown>[]>>;
};

export async function exportBackup(currentSettings?: Record<string, unknown>): Promise<Backup> {
  const db = await getDb();
  const tables: Backup['tables'] = {};
  const counts: Backup['counts'] = {};
  for (const t of TABLES) {
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
    tables[t] = rows;
    counts[t] = rows.length;
  }
  // Settings live in memory until something changes; always carry the effective values.
  if (currentSettings) {
    const rows = Object.entries(currentSettings).map(([key, value]) => ({ key, value: JSON.stringify(value) }));
    tables.settings = rows;
    counts.settings = rows.length;
  }
  return { app: 'ward', version: 1, createdAt: new Date().toISOString(), counts, tables };
}

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text) as Backup;
  if (!data || data.app !== 'ward' || !data.tables) throw new Error('INVALID_BACKUP');
  return data;
}

/** Replaces all local data with the backup contents. */
export async function restoreBackup(data: Backup): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const t of [...TABLES].reverse()) await db.execAsync(`DELETE FROM ${t}`);
    for (const t of TABLES) {
      const rows = data.tables[t] ?? [];
      for (const row of rows) {
        const cols = Object.keys(row);
        if (!cols.length) continue;
        const sql = `INSERT OR REPLACE INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
        await db.runAsync(sql, ...cols.map((c) => (row[c] === undefined ? null : (row[c] as never))));
      }
    }
  });
}
