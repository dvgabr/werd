import { useCallback } from 'react';
import { useRouter } from 'expo-router';

/**
 * Back for screens that can also be opened directly (deep link, notification,
 * browser refresh). `router.back()` alone is a no-op when there is no history,
 * so a screen would look stuck; fall back to the tabs root instead.
 */
export function useGoBack(fallback = '/(tabs)') {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  }, [router, fallback]);
}
