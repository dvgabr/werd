import { cloudProvider } from '../cloud';
import { secureSessionStore } from '../auth/session';
import { syncOnce } from './engine';
import { shouldAutoSync } from './auto-policy';

/**
 * Sync when the app comes back to the front (Stage 6 Phase D).
 *
 * Only when a backend is configured, this device is signed in, and the last pass
 * is old enough. A failure here is silent on purpose: the queue keeps the work,
 * the sync screen shows the state, and nothing about recording worship changes.
 */
export { AUTO_SYNC_MIN_GAP_MS } from './auto-policy';

export async function maybeAutoSync(lastSyncAt: string | null, now = Date.now(), opts: { force?: boolean } = {}): Promise<boolean> {
  const provider = cloudProvider();
  if (provider.id === 'none') return false;
  const session = await secureSessionStore.load();
  if (!session?.accessToken) return false;
  if (!opts.force && !shouldAutoSync(lastSyncAt, now)) return false;
  try {
    await syncOnce(provider);
    return true;
  } catch {
    return false;
  }
}
