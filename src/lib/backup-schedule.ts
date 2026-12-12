/**
 * When an automatic cloud backup is due (Stage 6 Phase C).
 *
 * Pure so the rule is testable: the app decides "is a backup due?" from a stored
 * timestamp, and nothing about the answer depends on a network being present.
 */
export type BackupFrequency = 'off' | 'daily' | 'weekly';

export const BACKUP_INTERVALS_MS: Record<Exclude<BackupFrequency, 'off'>, number> = {
  daily: 24 * 3600000,
  weekly: 7 * 24 * 3600000,
};

export function isBackupDue(args: {
  frequency: BackupFrequency;
  lastAt: string | null;
  now: number;
  /** Do not upload more than once an hour even if asked twice. */
  minGapMs?: number;
}): boolean {
  if (args.frequency === 'off') return false;
  const interval = BACKUP_INTERVALS_MS[args.frequency];
  const last = args.lastAt ? Date.parse(args.lastAt) : NaN;
  if (!Number.isFinite(last)) return true;
  const gap = Math.max(interval, args.minGapMs ?? 3600000);
  return args.now - last >= gap;
}

/** One file per account per day, so an accidental repeat overwrites instead of piling up. */
export function backupObjectPath(userId: string, date: Date): string {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `${userId}/ward-backup-${day}.json`;
}
