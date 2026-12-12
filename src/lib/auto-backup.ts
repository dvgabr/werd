import { cloudProvider } from '../cloud';
import { createBackupStore } from '../cloud/backup-store';
import { resolveCloudConfig } from '../cloud/config';
import { secureSessionStore } from '../auth/session';
import { exportBackup } from '../db/backup';
import { saveSettingsPatch } from '../db/repositories';
import { backupObjectPath, isBackupDue } from './backup-schedule';
import type { Settings } from '../types';

/**
 * The automatic cloud backup (Stage 6 Phase C).
 *
 * It runs when the app comes to the front and only when all of these hold: a
 * backend is configured, this device is signed in, the user turned backups on,
 * and the interval has passed. Every failure is recorded and shown in the backup
 * screen; nothing here can block or interrupt recording worship.
 */
export async function maybeAutoBackup(settings: Settings): Promise<{ uploaded: boolean; error: string | null }> {
  if (settings.backupFrequency === 'off') return { uploaded: false, error: null };
  if (!isBackupDue({ frequency: settings.backupFrequency, lastAt: settings.backupLastAt, now: Date.now() })) {
    return { uploaded: false, error: null };
  }
  const config = resolveCloudConfig(process.env);
  if (!config) return { uploaded: false, error: null };
  const session = await secureSessionStore.load();
  if (!session?.accessToken) return { uploaded: false, error: null };

  try {
    const provider = cloudProvider();
    if (provider.id === 'none') return { uploaded: false, error: null };
    const backup = await exportBackup(settings as unknown as Record<string, unknown>);
    const store = createBackupStore(config, session.accessToken);
    const at = new Date();
    await store.upload(backupObjectPath(session.userId, at), JSON.stringify(backup));
    await saveSettingsPatch({ backupLastAt: at.toISOString(), backupLastError: null });
    return { uploaded: true, error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await saveSettingsPatch({ backupLastError: message.slice(0, 200) }).catch(() => {});
    return { uploaded: false, error: message };
  }
}
