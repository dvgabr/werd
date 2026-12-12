/**
 * The backup file format, kept free of any database or Expo import so the same
 * code runs on the device and in the Node tests.
 *
 * Format version 2 carries the schema version, a per-table count and a checksum.
 * Version 1 files (the format shipped before Stage 6) are still readable, but a
 * restore reports which tables they never contained instead of pretending the
 * file was complete.
 */
import { USER_TABLES, type UserTable } from './tables';

export const BACKUP_FORMAT_VERSION = 2;
export const BACKUP_APP_ID = 'ward';

export type BackupTable = UserTable;
export type BackupRow = Record<string, unknown>;
export type BackupTables = Record<string, BackupRow[]>;

export type BackupFile = {
  app: typeof BACKUP_APP_ID;
  version: number;
  /** PRAGMA user_version of the database the file was written from. */
  schemaVersion: number;
  createdAt: string;
  counts: Record<string, number>;
  checksum: string;
  tables: BackupTables;
};

export type BackupSummary = {
  version: number;
  schemaVersion: number;
  createdAt: string;
  counts: Record<string, number>;
  totalRows: number;
  /** Tables the file has no section for, so the UI can say what is missing. */
  missingTables: UserTable[];
};

export type BackupErrorCode =
  | 'INVALID_JSON'
  | 'NOT_A_BACKUP'
  | 'UNSUPPORTED_VERSION'
  | 'NEWER_SCHEMA'
  | 'UNKNOWN_TABLE'
  | 'UNKNOWN_COLUMN'
  | 'COUNT_MISMATCH'
  | 'CHECKSUM_MISMATCH'
  | 'BAD_ROW';

export class BackupError extends Error {
  code: BackupErrorCode;
  detail?: string;
  constructor(code: BackupErrorCode, detail?: string) {
    super(code);
    this.name = 'BackupError';
    this.code = code;
    this.detail = detail;
  }
}

/** Key-sorted JSON, so the checksum never depends on object key order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
  return `{${entries.join(',')}}`;
}

/** FNV-1a 32-bit over the stable JSON. Cheap, deterministic, and enough to catch a damaged file. */
export function checksumOf(tables: BackupTables): string {
  const text = stableStringify(tables);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function buildBackup(args: {
  tables: BackupTables;
  schemaVersion: number;
  createdAt?: string;
  settingsOverride?: Record<string, unknown>;
}): BackupFile {
  const tables: BackupTables = {};
  for (const table of USER_TABLES) {
    const rows = args.tables[table];
    if (rows) tables[table] = rows;
  }
  // Settings live in memory until something changes; carry the effective values.
  if (args.settingsOverride) {
    tables.settings = Object.entries(args.settingsOverride).map(([key, value]) => ({ key, value: JSON.stringify(value) }));
  }
  const counts: Record<string, number> = {};
  for (const [table, rows] of Object.entries(tables)) counts[table] = rows.length;
  return {
    app: BACKUP_APP_ID,
    version: BACKUP_FORMAT_VERSION,
    schemaVersion: args.schemaVersion,
    createdAt: args.createdAt ?? new Date().toISOString(),
    counts,
    checksum: checksumOf(tables),
    tables,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Reads and validates a backup file before anything is written.
 *
 * `allowedColumns` is the live schema (`PRAGMA table_info` per table): a column
 * name that is not in it is rejected. That is both a data check and the reason a
 * crafted file cannot put SQL into a column list.
 */
export function parseBackup(
  text: string,
  opts: { allowedColumns: Record<string, string[]>; currentSchemaVersion: number; requireComplete?: boolean },
): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('INVALID_JSON');
  }
  if (!isPlainObject(data) || data.app !== BACKUP_APP_ID) throw new BackupError('NOT_A_BACKUP');
  const version = Number(data.version ?? 1);
  if (!Number.isFinite(version) || version < 1 || version > BACKUP_FORMAT_VERSION) {
    throw new BackupError('UNSUPPORTED_VERSION', String(data.version));
  }
  const schemaVersion = Number(data.schemaVersion ?? 0);
  if (schemaVersion > opts.currentSchemaVersion) throw new BackupError('NEWER_SCHEMA', String(schemaVersion));
  if (!isPlainObject(data.tables)) throw new BackupError('NOT_A_BACKUP');

  const known = new Set<string>(USER_TABLES);
  const tables: BackupTables = {};
  for (const [table, rows] of Object.entries(data.tables as Record<string, unknown>)) {
    if (!known.has(table)) throw new BackupError('UNKNOWN_TABLE', table);
    if (!Array.isArray(rows)) throw new BackupError('BAD_ROW', table);
    const allowed = new Set(opts.allowedColumns[table] ?? []);
    const clean: BackupRow[] = [];
    for (const row of rows) {
      if (!isPlainObject(row)) throw new BackupError('BAD_ROW', table);
      const out: BackupRow = {};
      for (const [column, value] of Object.entries(row)) {
        if (!allowed.has(column)) throw new BackupError('UNKNOWN_COLUMN', `${table}.${column}`);
        if (value !== null && typeof value === 'object') throw new BackupError('BAD_ROW', `${table}.${column}`);
        out[column] = value;
      }
      clean.push(out);
    }
    tables[table] = clean;
  }

  const counts: Record<string, number> = {};
  for (const [table, rows] of Object.entries(tables)) counts[table] = rows.length;

  const declared = isPlainObject(data.counts) ? (data.counts as Record<string, unknown>) : null;
  if (declared) {
    for (const [table, n] of Object.entries(declared)) {
      if (counts[table] === undefined) throw new BackupError('COUNT_MISMATCH', table);
      if (Number(n) !== counts[table]) throw new BackupError('COUNT_MISMATCH', table);
    }
  }
  const checksum = typeof data.checksum === 'string' ? data.checksum : null;
  if (checksum && checksumOf(tables) !== checksum) throw new BackupError('CHECKSUM_MISMATCH');

  const missing = USER_TABLES.filter((t) => !tables[t]);
  if (opts.requireComplete && missing.length) throw new BackupError('NOT_A_BACKUP', `missing:${missing.join(',')}`);

  return {
    app: BACKUP_APP_ID,
    version,
    schemaVersion,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date(0).toISOString(),
    counts,
    checksum: checksum ?? checksumOf(tables),
    tables,
  };
}

export function summarizeBackup(file: BackupFile): BackupSummary {
  const counts = file.counts ?? {};
  const totalRows = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return {
    version: file.version,
    schemaVersion: file.schemaVersion,
    createdAt: file.createdAt,
    counts,
    totalRows,
    missingTables: USER_TABLES.filter((t) => !file.tables[t]),
  };
}

/** Tables a version 1 file never carried, so the UI can warn before overwriting. */
export function incompleteTables(file: BackupFile): UserTable[] {
  return USER_TABLES.filter((t) => !file.tables[t]);
}

export type SqlStatement = { sql: string; params: unknown[] };

/**
 * The statements a restore runs: empty every table (children first), then write
 * the file's rows back in dependency order. Only columns that exist in the live
 * schema are written, and values are always bound, never interpolated.
 */
export function restoreStatements(data: BackupFile, allowedColumns: Record<string, string[]>): SqlStatement[] {
  const out: SqlStatement[] = [];
  for (const table of [...USER_TABLES].reverse()) out.push({ sql: `DELETE FROM ${table}`, params: [] });
  for (const table of USER_TABLES) {
    const rows = data.tables[table] ?? [];
    const known = new Set(allowedColumns[table] ?? []);
    for (const row of rows) {
      const cols = Object.keys(row).filter((c) => known.has(c));
      if (!cols.length) continue;
      out.push({
        sql: `INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
        params: cols.map((c) => (row[c] === undefined ? null : row[c])),
      });
    }
  }
  return out;
}
