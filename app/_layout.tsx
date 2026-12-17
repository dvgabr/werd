import React, { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { attachNotificationActions } from '../src/lib/notification-actions';
import { Splash } from '../src/components/Splash';
import { UndoBar } from '../src/components/UndoBar';
import { WriteErrorBar } from '../src/components/WriteErrorBar';
import { WorksDownloadBar } from '../src/components/WorksDownloadBar';
import { ensureWorksDownloaded } from '../src/lib/works-download';
import { ensureNawawiLoaded } from '../src/content/nawawi';
import { useDayRollover } from '../src/hooks/useDayRollover';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { ListeningHost } from '../src/features/listening/player';
import { DailyAdhkarFab } from '../src/features/adhkar/DailyAdhkarFab';

export default function RootLayout() {
  const [loaded] = useFonts({
    PlexRegular: require('../assets/fonts/IBMPlexSansArabic-Regular.ttf'),
    PlexMedium: require('../assets/fonts/IBMPlexSansArabic-Medium.ttf'),
    PlexSemiBold: require('../assets/fonts/IBMPlexSansArabic-SemiBold.ttf'),
    Amiri: require('../assets/fonts/Amiri-Regular.ttf'),
    AmiriQuran: require('../assets/fonts/AmiriQuran.ttf'),
    AmiriText: require('../assets/fonts/Amiri-Regular.ttf'),
    AmiriTextBold: require('../assets/fonts/Amiri-Bold.ttf'),
    Cairo: require('../assets/fonts/Cairo.ttf'),
    ArefRuqaa: require('../assets/fonts/ArefRuqaa-Regular.ttf'),
    ArefRuqaaBold: require('../assets/fonts/ArefRuqaa-Bold.ttf'),
    Hafs: require('../assets/fonts/UthmanicHafs_V22.ttf'),
  });
  const init = useStore((s) => s.init);
  const ready = useStore((s) => s.ready);
  const error = useStore((s) => s.error);
  const { colors, scheme } = useTheme();
  const [showSplash, setShowSplash] = useState(true);
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    init();
  }, [init]);

  // The works that used to ship in the bundle are fetched once, after the store
  // is ready, so a fresh install reads offline from then on.
  useEffect(() => {
    if (!ready) return;
    void ensureWorksDownloaded();
    void ensureNawawiLoaded();
  }, [ready]);

  // Keep the splash up briefly even when everything loads instantly, so it reads as a
  // designed screen instead of a flicker.
  useEffect(() => {
    const timer = setTimeout(() => setMinElapsed(true), 850);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => attachNotificationActions(), []);
  useDayRollover();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <ErrorBoundary>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'slide_from_right',
            }}
          />
          <ListeningHost />
          <UndoBar />
          <WriteErrorBar />
          <WorksDownloadBar />
          <DailyAdhkarFab />
          {showSplash ? <Splash ready={loaded && ready && minElapsed} error={error} onDone={() => setShowSplash(false)} /> : null}
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
