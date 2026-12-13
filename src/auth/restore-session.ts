import { CloudError, type CloudProvider } from '../sync/types';
import { sessionIsFresh, type SessionStore, type StoredSession } from './session-model';

/** Shared by startup, foreground and account screen. A network failure does not
 * discard securely stored credentials; the next foreground can try again. */
export function createSessionRestorer(store: SessionStore) {
  let flight: Promise<StoredSession | null> | null = null;
  return (provider: CloudProvider): Promise<StoredSession | null> => {
    if (provider.id === 'none') return Promise.resolve(null);
    if (flight) return flight;
    flight = (async () => {
      const stored = await store.load();
      if (!stored?.accessToken) return null;
      const current = await provider.auth.currentSession();
      if (current?.userId === stored.userId && sessionIsFresh(stored, Date.now())) return stored;
      try {
        const restored = await provider.auth.restore({ access: stored.accessToken, refresh: stored.refreshToken, expiresAt: stored.expiresAt });
        if (!restored?.tokens || restored.userId !== stored.userId) throw new CloudError('NO_SESSION');
        // Sign-out may happen while the restore request is in flight.
        const latest = await store.load();
        if (!latest || latest.accessToken !== stored.accessToken) return null;
        const session: StoredSession = { accessToken: restored.tokens.access, refreshToken: restored.tokens.refresh,
          expiresAt: restored.expiresAt ? Date.parse(restored.expiresAt) : null, userId: restored.userId, email: restored.email };
        await store.save(session);
        return session;
      } catch (e) {
        if (e instanceof CloudError && e.code === 'NO_SESSION') {
          if ((await store.load())?.accessToken === stored.accessToken) await store.clear();
        }
        throw e;
      }
    })().finally(() => { flight = null; });
    return flight;
  };
}
