import * as SecureStore from 'expo-secure-store';
import { createSessionRestorer } from './restore-session';
import { Platform } from 'react-native';

/**
 * Where the session token lives (Stage 6 §6).
 *
 * The token goes in the platform's secure storage, never in the SQLite database
 * or in AsyncStorage, and the password is never stored at all. On web there is no
 * secure store, so the session is kept in memory for the tab's lifetime and the
 * user signs in again next time.
 */

import type { SessionStore, StoredSession } from './session-model';

export type { SessionStore, StoredSession } from './session-model';
export { sessionIsFresh } from './session-model';

const KEY = 'ward.session';

let memory: StoredSession | null = null;

export const secureSessionStore: SessionStore = {
  async load() {
    if (Platform.OS === 'web') return memory;
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) as StoredSession : null;
  },
  async save(session) {
    if (Platform.OS === 'web') {
      memory = session;
      return;
    }
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  },
  async clear() {
    memory = null;
    if (Platform.OS === 'web') return;
    try {
      await SecureStore.deleteItemAsync(KEY);
    } catch {
      /* nothing stored */
    }
  },
};

export const restoreCloudSession = createSessionRestorer(secureSessionStore);
