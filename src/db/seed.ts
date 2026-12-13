import type { Settings } from '../types';
import { listActivities, insertActivity } from './repositories';
import { uid } from '../lib/format';
import { missingDefaults } from './default-activities';

export { defaultActivities, missingDefaults } from './default-activities';

/** Adds any default activity an older install never received, without touching existing rows. */
export async function seedMissingDefaults(settings: Settings): Promise<void> {
  const existing = await listActivities(true);
  for (const a of missingDefaults(settings, existing)) {
    await insertActivity({ ...a, id: a.id || uid('act') });
  }
}
