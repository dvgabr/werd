/**
 * How a failed local write is described to the user (Stage 6 §12). The raw
 * database message never reaches the screen; it is mapped to one of three
 * actionable states.
 */
export type WriteFailureKind = 'WRITE_DISK_FULL' | 'WRITE_BUSY' | 'WRITE_FAILED';

export function writeFailureKind(e: unknown): WriteFailureKind {
  const text = e instanceof Error ? e.message : String(e);
  if (/disk|full|ENOSPC|SQLITE_FULL/i.test(text)) return 'WRITE_DISK_FULL';
  if (/locked|busy|SQLITE_BUSY/i.test(text)) return 'WRITE_BUSY';
  return 'WRITE_FAILED';
}
