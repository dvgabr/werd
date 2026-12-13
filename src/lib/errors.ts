/**
 * One place that classifies a failure and picks the sentence the user sees
 * (Stage 6 §12).
 *
 * Screens used to invent their own wording per call site, which is how the same
 * network failure read three different ways. Nothing here shows a raw message:
 * the classification decides, and the translation layer supplies the words.
 */
import { CloudError } from '../sync/types';
import { BackupError } from '../db/backup-format';

export type ErrorKind = 'network' | 'database' | 'storage' | 'auth' | 'validation' | 'unconfigured' | 'account-mismatch' | 'unknown';

export function classifyError(e: unknown): ErrorKind {
  if (e instanceof CloudError) {
    if (e.code === 'NETWORK') return 'network';
    if (e.code === 'NO_SESSION' || e.code === 'INVALID_CREDENTIALS') return 'auth';
    if (e.code === 'ACCOUNT_MISMATCH') return 'account-mismatch';
    if (e.code === 'UNCONFIGURED') return 'unconfigured';
    return 'unknown';
  }
  if (e instanceof BackupError) return 'validation';
  const text = e instanceof Error ? e.message : String(e);
  if (/ENOSPC|disk (is )?full|SQLITE_FULL|no space/i.test(text)) return 'storage';
  if (/SQLITE_|database|no such table|constraint/i.test(text)) return 'database';
  if (/network|fetch|timeout|offline|ENOTFOUND|ECONN/i.test(text)) return 'network';
  if (/invalid|required|schema|parse|JSON/i.test(text)) return 'validation';
  return 'unknown';
}

/** The translation key for a kind; every screen renders the same sentence for the same failure. */
export function errorMessageKey(kind: ErrorKind): string {
  switch (kind) {
    case 'network':
      return 'err.network';
    case 'database':
      return 'err.database';
    case 'storage':
      return 'err.storage';
    case 'auth':
      return 'err.auth';
    case 'validation':
      return 'err.validation';
    case 'account-mismatch':
      return 'sync.accountMismatch';
    case 'unconfigured':
      return 'account.notConfigured';
    default:
      return 'err.unknown';
  }
}

export function errorKeyFor(e: unknown): string {
  return errorMessageKey(classifyError(e));
}
