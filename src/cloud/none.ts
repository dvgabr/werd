import { CloudError, type CloudProvider, type CloudStatus } from '../sync/types';

/**
 * The provider used when no backend is configured. This is the shipping state
 * today: there is no Supabase project and no keys, so every cloud call reports
 * UNCONFIGURED instead of pretending to work. The app is unaffected: SQLite is
 * the source of truth and every screen works offline.
 */
export const noneProvider: CloudProvider = {
  id: 'none',
  async status(): Promise<CloudStatus> {
    return 'unconfigured';
  },
  auth: {
    async signUp() {
      throw new CloudError('UNCONFIGURED');
    },
    async signIn() {
      throw new CloudError('UNCONFIGURED');
    },
    async signOut() {
      /* nothing to end */
    },
    async requestPasswordReset() {
      throw new CloudError('UNCONFIGURED');
    },
    async deleteAccount() {
      throw new CloudError('UNCONFIGURED');
    },
    async currentSession() {
      return null;
    },
    async restore() {
      return null;
    },
  },
  store: {
    async push() {
      throw new CloudError('UNCONFIGURED');
    },
    async pull() {
      throw new CloudError('UNCONFIGURED');
    },
    async deleteAll() {
      throw new CloudError('UNCONFIGURED');
    },
  },
};
