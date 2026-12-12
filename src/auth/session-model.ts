/**
 * The session shape and its freshness rule, kept free of React Native imports so
 * it can be tested directly.
 */

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms, or null when the provider did not say. */
  expiresAt: number | null;
  userId: string;
  email: string | null;
};

export interface SessionStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

/** A session is usable until a minute before it expires, so a request never dies mid-flight. */
export function sessionIsFresh(session: StoredSession, now: number, skewMs = 60000): boolean {
  if (session.expiresAt === null) return true;
  return session.expiresAt - skewMs > now;
}
