import Constants from 'expo-constants';
import { noneProvider } from './none';
import { resolveCloudConfig as resolve } from './config';
import { createSupabaseProvider } from './supabase';
import type { CloudProvider } from '../sync/types';

/**
 * Chooses the backend once (Stage 6 Phase B).
 *
 * With no URL and key in the build, the app uses the "none" provider and says so
 * plainly in the UI. Keys come from the environment at build time
 * (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY), never from source.
 */
export function resolveCloudConfig(env: Record<string, string | undefined> = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
}) {
  return resolve(env, (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>);
}

let cached: CloudProvider | null = null;

export function cloudProvider(): CloudProvider {
  if (cached) return cached;
  const config = resolveCloudConfig();
  cached = config ? createSupabaseProvider(config) : noneProvider;
  return cached;
}

/** Test seam: forget the resolved provider. */
export function resetCloudProvider(): void {
  cached = null;
}
