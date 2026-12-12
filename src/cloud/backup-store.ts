import { CloudError } from '../sync/types';

/**
 * Cloud backup storage (Stage 6 Phase C).
 *
 * The backup file is the same versioned JSON the manual export produces, so a
 * cloud restore and a file restore go through the same validation. It is kept in
 * the user's own folder in a private bucket, and the path always starts with the
 * user id, which the storage policies use.
 *
 * Built and unit-tested against a stub server; there is no bucket and no key yet,
 * so nothing here has run against a real Supabase project.
 */

export type BackupStoreConfig = { url: string; anonKey: string; bucket?: string; fetchImpl?: typeof fetch };

export interface BackupStore {
  upload(path: string, body: string): Promise<{ path: string; bytes: number }>;
  download(path: string): Promise<string | null>;
  remove(path: string): Promise<void>;
}

export function createBackupStore(cfg: BackupStoreConfig, accessToken: string): BackupStore {
  const base = cfg.url.replace(/\/+$/, '');
  const bucket = cfg.bucket ?? 'ward-backups';
  const doFetch = cfg.fetchImpl ?? fetch;

  async function call(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await doFetch(`${base}/storage/v1/${path}`, {
        ...init,
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${accessToken}`,
          ...(init.headers as Record<string, string> | undefined),
        },
      });
    } catch (e) {
      throw new CloudError('NETWORK', e instanceof Error ? e.message : String(e));
    }
    if (response.status === 401 || response.status === 403) throw new CloudError('NO_SESSION');
    return response;
  }

  return {
    async upload(path, body) {
      const res = await call(`object/${bucket}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-upsert': 'true' },
        body,
      });
      if (!res.ok) throw new CloudError('REJECTED', `${res.status}`);
      return { path, bytes: body.length };
    },
    async download(path) {
      const res = await call(`object/${bucket}/${path}`, { method: 'GET' });
      if (res.status === 404) return null;
      if (!res.ok) throw new CloudError('REJECTED', `${res.status}`);
      return res.text();
    },
    async remove(path) {
      const res = await call(`object/${bucket}/${path}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new CloudError('REJECTED', `${res.status}`);
    },
  };
}
