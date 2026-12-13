import type { UserTable } from './tables';

export const NATURAL_KEYS = {
  daily_records: ['activity_id', 'date'],
  prayer_records: ['prayer', 'date'],
  dhikr_sessions: ['dhikr_id', 'date'],
  fasting_records: ['date'],
  routine_steps: ['routine_id', 'activity_id'],
  routine_records: ['routine_id', 'date'],
} as const satisfies Partial<Record<UserTable, readonly string[]>>;

export type NaturalTable = keyof typeof NATURAL_KEYS;
export const naturalTables = Object.keys(NATURAL_KEYS) as NaturalTable[];

/** Hex-encoded UTF-8 parts are reversible and collision-free, unlike a short hash. */
export function naturalId(table: NaturalTable, ...parts: string[]): string {
  return table + ':' + parts.map((s) => encodeURIComponent(s).replace(/%([0-9A-F]{2})|[^%]/g,
    (c, octet?: string) => (octet ?? c.charCodeAt(0).toString(16).padStart(2, '0')).toLowerCase())).join(':');
}

function idSql(table: NaturalTable, prefix = ''): string {
  return `'${table}:' || ${NATURAL_KEYS[table].map((key) => `lower(hex(${prefix}${key}))`).join(" || ':' || ")}`;
}

/** No declared foreign keys reference these six record IDs. Both their old
 * identities and existing queue operations are remapped atomically. */
export const canonicalizeNaturalIds = naturalTables.flatMap((table) => {
  const id = idSql(table);
  const model = (column: string) => column.replace(/_([a-z])/g, (_, character: string) => character.toUpperCase());
  const legacyParts = NATURAL_KEYS[table].map((column) => `COALESCE(json_extract(payload,'$.${column}'), json_extract(payload,'$.${model(column)}'))`);
  return [
    `UPDATE sync_ops AS q SET entity_id=(SELECT ${id} FROM ${table} WHERE id=q.entity_id)
     WHERE entity_type='${table}' AND EXISTS (SELECT 1 FROM ${table} WHERE id=q.entity_id)`,
    `UPDATE sync_ops SET entity_id='${table}:' || ${legacyParts.map((part) => `lower(hex(${part}))`).join(" || ':' || ")}
     WHERE entity_type='${table}' AND payload_format=0 AND payload IS NOT NULL AND json_valid(payload)
       AND ${legacyParts.map((part) => `${part} IS NOT NULL`).join(' AND ')}`,
    `UPDATE sync_conflicts AS c SET entity_id=(SELECT ${id} FROM ${table} WHERE id=c.entity_id)
     WHERE entity_type='${table}' AND EXISTS (SELECT 1 FROM ${table} WHERE id=c.entity_id)`,
    `UPDATE ${table} SET id=${id} WHERE id <> ${id}`,
  ];
});
