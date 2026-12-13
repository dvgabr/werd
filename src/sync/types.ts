/**
 * The shapes cloud sync is written against (Stage 6 Phase B).
 *
 * Nothing here imports a backend: the app talks to `CloudProvider`, and exactly
 * one implementation is chosen at build time. That is what keeps SQLite the
 * source of truth and the app fully usable with no account and no network.
 */

export type SyncOpKind = 'upsert' | 'delete';

/** One local change waiting to reach the cloud. Mirrors a row in `sync_ops`. */
export type SyncOp = {
  id: string;
  entityType: string;
  entityId: string;
  op: SyncOpKind;
  /** JSON of the row as it was written locally. Never the bundled content. */
  payload: string | null;
  baseVersion?: string;
  createdAt: string;
  retryCount: number;
  status: 'pending' | 'sent' | 'failed';
  lastError: string | null;
};

export type PushResult = {
  /** Operation ids the server accepted. */
  accepted: string[];
  /** Operation ids it refused, with a reason code the UI can explain. */
  rejected: { id: string; reason: string; current?: RemoteChange }[];
  versions?: Record<string, string>;
  written?: Record<string, RemoteChange>;
};

export type RemoteChange = {
  entityType: string;
  entityId: string;
  op: SyncOpKind;
  payload: string | null;
  /** Server time of the change, used to order what comes back. */
  updatedAt: string;
  rev: number;
  serverVersion?: string;
};

export type PullCursors = Partial<Record<import('../db/tables').UserTable, string>>;
export type PullResult = { changes: RemoteChange[]; cursors: PullCursors; hasMore: boolean };

export type Session = {
  userId: string;
  email: string | null;
  expiresAt: string | null;
  /** Tokens are returned once, so the device can keep the session in secure storage. */
  tokens: { access: string; refresh: string } | null;
};

export interface CloudAuth {
  signUp(email: string, password: string): Promise<Session>;
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  /** Sends a reset mail. Always resolves the same way, so it never reveals whether an account exists. */
  requestPasswordReset(email: string): Promise<void>;
  /** Deletes the account and its cloud data. Local data is a separate, explicit choice. */
  deleteAccount(): Promise<void>;
  currentSession(): Promise<Session | null>;
  /** Re-attaches a session that was kept in secure storage across app restarts. */
  restore(tokens: { access: string; refresh: string; expiresAt: number | null }): Promise<Session | null>;
}

export interface CloudStore {
  push(ops: SyncOp[]): Promise<PushResult>;
  pull(since: PullCursors | null, limit?: number): Promise<PullResult>;
  /** Removes the user's cloud rows. Only ever called by an explicit user action. */
  deleteAll(): Promise<void>;
}

export type CloudStatus = 'unconfigured' | 'signed-out' | 'signed-in';

export interface CloudProvider {
  /** 'none' when no backend is configured, 'supabase' when it is. */
  id: 'none' | 'supabase';
  status(): Promise<CloudStatus>;
  auth: CloudAuth;
  store: CloudStore;
}

/** A refusal the UI can turn into a sentence, instead of a raw provider error. */
export class CloudError extends Error {
  code: 'UNCONFIGURED' | 'NO_SESSION' | 'NETWORK' | 'REJECTED' | 'INVALID_CREDENTIALS' | 'ACCOUNT_MISMATCH' | 'UNKNOWN';
  constructor(code: CloudError['code'], detail?: string) {
    super(detail ?? code);
    this.name = 'CloudError';
    this.code = code;
  }
}
