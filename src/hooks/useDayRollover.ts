import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useStore } from '../store';
import { maybeAutoBackup } from '../lib/auto-backup';
import { maybeAutoSync } from '../sync/auto';
import { watchConnectivity } from '../sync/network';

/**
 * Keeps the app on the right day (Stage 6 Phase A).
 *
 * Two things used to go wrong without this: an app left open past midnight kept
 * writing to yesterday's records, and reminders stayed scheduled on the day and
 * the timezone they were planned in. Now the day is re-read when the clock
 * crosses midnight and whenever the app comes back to the foreground, and the
 * screens follow the store without a reload.
 */
export function useDayRollover(): void {
  const syncDay = useStore((s) => s.syncDay);
  const ready = useStore((s) => s.ready);

  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const armMidnight = () => {
      if (timer) clearTimeout(timer);
      const now = new Date();
      const next = new Date(now);
      next.setHours(24, 0, 0, 50);
      const wait = Math.max(1000, next.getTime() - now.getTime());
      timer = setTimeout(() => {
        void syncDay();
        armMidnight();
      }, wait);
    };

    const autoSync = async (force = false) => {
      if (await maybeAutoSync(useStore.getState().settings.syncLastAt, Date.now(), { force })) {
        const state = useStore.getState();
        await state.loadDay(state.date);
      }
    };
    const runAutoSync = (force = false) => {
      void autoSync(force).catch(() => console.warn('Automatic sync: could not reload local records'));
    };
    armMidnight();
    // Restore the secure session at startup before attempting cloud writes.
    runAutoSync();
    // The queue moves the moment the network comes back, not only on foreground.
    const stopWatching = watchConnectivity(() => {
      runAutoSync(true);
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void syncDay();
      const current = useStore.getState().settings;
      void maybeAutoBackup(current);
      runAutoSync();
      armMidnight();
    });

    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
      stopWatching();
    };
  }, [ready, syncDay]);
}
