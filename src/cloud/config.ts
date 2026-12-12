/**
 * Reads the backend configuration from the build environment (Stage 6 §14).
 * Pure, so the "no keys means no cloud" rule is tested instead of assumed.
 */
export type CloudConfig = { url: string; anonKey: string };

export function resolveCloudConfig(
  env: Record<string, string | undefined>,
  extra: Record<string, unknown> = {},
): CloudConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL ?? (typeof extra.supabaseUrl === 'string' ? extra.supabaseUrl : undefined);
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? (typeof extra.supabaseAnonKey === 'string' ? extra.supabaseAnonKey : undefined);
  if (!url || !anonKey) return null;
  if (!/^https:\/\//.test(url)) return null;
  return { url, anonKey };
}
