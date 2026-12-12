import React from 'react';
import { Redirect } from 'expo-router';
import { useStore } from '../src/store';

/**
 * The launch route. `onboarded` comes from the saved settings row, which is read
 * asynchronously on startup, so this waits for the store to be ready before it
 * decides. Redirecting earlier would always send a returning user to onboarding.
 */
export default function Index() {
  const ready = useStore((s) => s.ready);
  const onboarded = useStore((s) => s.settings.onboarded);
  if (!ready) return null;
  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
