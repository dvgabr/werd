import { cloudProvider } from '../cloud';
import { restoreCloudSession } from '../auth/session';
import { saveSettingsPatch } from '../db/repositories';
import { classifyError } from '../lib/errors';
import { syncOnce } from './engine';
import { shouldAutoSync } from './auto-policy';

export { AUTO_SYNC_MIN_GAP_MS } from './auto-policy';

let running = false;
let lastSuccess: string | null = null;

export async function maybeAutoSync(lastSyncAt: string | null, now = Date.now(), opts: { force?: boolean } = {}): Promise<boolean> {
  const provider = cloudProvider();
  if (provider.id === 'none' || running) return false;
  running = true;
  try {
    if (!await restoreCloudSession(provider)) return false;
    if (!opts.force && !shouldAutoSync(lastSuccess ?? lastSyncAt, now)) return false;
    const result = await syncOnce(provider);
    lastSuccess = result.at;
    return true;
  } catch (error) {
    const kind = classifyError(error);
    try { await saveSettingsPatch({ syncLastError: kind }); }
    catch { console.warn('Automatic sync: diagnostic could not be saved'); }
    return false;
  } finally {
    running = false;
  }
}
