import { useEffect } from 'react';
import { createAudioPlayer, setAudioModeAsync, useAudioPlayerStatus, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { create } from 'zustand';
import { RECITERS, SURAH_COUNT, neighbourSurah, surahAudioUrl } from '../../data/listening';
import { surahLabel } from '../../content/quran';

/**
 * One player for the whole app.
 *
 * The player object lives outside React so the sound keeps going when the
 * listening screen unmounts: moving to another screen only hides the surface,
 * it does not stop the audio. The store holds what the screens read.
 */
export type Track = {
  /** Stable id: the station slug, or `reciter:surah` for a recitation. */
  id: string;
  kind: 'radio' | 'surah';
  title: string;
  subtitle: string;
  url: string;
  reciterId?: string;
  surah?: number;
};

type ListeningState = {
  track: Track | null;
  playing: boolean;
  loaded: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  /** Set when a stream or a file did not start, so the screen can say so. */
  failure: boolean;
  /** Playback speed for recitation. A live stream has no speed control. */
  rate: number;
  setRate: (rate: number) => void;
  play: (track: Track) => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  step: (direction: 1 | -1) => void;
  stop: () => void;
  sync: (status: AudioStatus) => void;
};

let player: AudioPlayer | null = null;
let watchdog: ReturnType<typeof setTimeout> | null = null;

function audio(): AudioPlayer | null {
  if (player) return player;
  try {
    player = createAudioPlayer(null, { updateInterval: 500 });
  } catch {
    // A platform without an audio backend still gets a screen that says so
    // instead of a crash on mount.
    player = null;
  }
  return player;
}

function clearWatchdog() {
  if (watchdog) {
    clearTimeout(watchdog);
    watchdog = null;
  }
}

export const useListening = create<ListeningState>()((set, get) => ({
  track: null,
  playing: false,
  loaded: false,
  buffering: false,
  position: 0,
  duration: 0,
  failure: false,
  rate: 1,

  play: (track) => {
    const instance = audio();
    clearWatchdog();
    if (!instance) {
      set({ track, failure: true, playing: false, loaded: false, buffering: false });
      return;
    }
    set({ track, failure: false, playing: false, loaded: false, buffering: true, position: 0, duration: 0 });
    try {
      instance.replace({ uri: track.url });
      // Speed only makes sense for a file; a live stream plays at its own rate.
      if (track.kind === 'surah') instance.setPlaybackRate(get().rate, 'high');
      else instance.setPlaybackRate(1, 'high');
      instance.play();
      // Lock-screen controls, where the platform has them: what is playing, by
      // whom, from which app, with play/pause and next/previous.
      try {
        instance.setActiveForLockScreen(true, {
          title: track.title,
          artist: track.subtitle,
          albumTitle: 'ورد',
        });
      } catch {
        // A platform without lock-screen controls still plays.
      }
    } catch {
      set({ failure: true, playing: false, buffering: false });
      return;
    }
    // A stream that never starts must say so instead of looking like it is
    // playing. Twelve seconds is long enough for a live stream to buffer.
    watchdog = setTimeout(() => {
      watchdog = null;
      if (instance.playing || instance.isLoaded) return;
      instance.pause();
      set({ failure: true, playing: false, buffering: false, loaded: false });
    }, 12000);
  },

  toggle: () => {
    const instance = audio();
    const { track, playing, failure } = get();
    if (!instance || !track) return;
    if (playing) {
      instance.pause();
      set({ playing: false });
      return;
    }
    if (failure) {
      get().play(track);
      return;
    }
    instance.play();
  },

  seek: (seconds) => {
    const instance = audio();
    const { duration } = get();
    if (!instance) return;
    const target = Math.max(0, Math.min(duration || seconds, seconds));
    instance.seekTo(target).catch(() => {});
    set({ position: target });
  },

  step: (direction) => {
    const { track } = get();
    if (!track || track.kind !== 'surah' || !track.surah || !track.reciterId) return;
    const next = neighbourSurah(track.surah, direction);
    if (next === null) return;
    const reciter = RECITERS.find((entry) => entry.id === track.reciterId);
    if (!reciter) return;
    get().play({
      id: `${reciter.id}:${next}`,
      kind: 'surah',
      title: surahLabel(next),
      subtitle: `${reciter.name} · ${next} / ${SURAH_COUNT}`,
      url: surahAudioUrl(reciter, next),
      reciterId: reciter.id,
      surah: next,
    });
  },

  setRate: (rate) => {
    const instance = audio();
    set({ rate });
    if (instance && get().track?.kind === 'surah') instance.setPlaybackRate(rate, 'high');
  },

  stop: () => {
    const instance = audio();
    clearWatchdog();
    // Closing the dock has to stop the sound, not just hide it: pause, drop the
    // source, and put the speed back for the next thing that plays.
    instance?.pause();
    try {
      instance?.replace(null);
    } catch {
      // A platform that will not clear the source still gets the pause above.
    }
    instance?.setPlaybackRate(1, 'high');
    try {
      instance?.clearLockScreenControls();
    } catch {
      // Nothing to clear on a platform without them.
    }
    set({ track: null, playing: false, loaded: false, buffering: false, position: 0, duration: 0, failure: false, rate: 1 });
  },

  sync: (status) => {
    const { track } = get();
    if (!track) return;
    const failed = status.playbackState?.includes('error') || status.playbackState === 'failed';
    set({
      playing: Boolean(status.playing),
      loaded: Boolean(status.isLoaded),
      buffering: Boolean(status.isBuffering),
      position: Number.isFinite(status.currentTime) ? status.currentTime : 0,
      duration: Number.isFinite(status.duration) ? status.duration : 0,
      failure: failed ? true : get().failure,
    });
  },
}));

/**
 * Binds the real player's status to the store. Mounted once, in the root
 * layout, so any screen can read playback without owning the sound.
 */
export function ListeningHost() {
  useEffect(() => {
    // The sound keeps going when he leaves the app or locks the phone, and the
    // stream keeps its own audio session instead of being paused by other apps.
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {});
  }, []);

  // Created once, on the first render that has a platform to create it on.
  // Without one (a static render) there is nothing to bind and nothing to show.
  const instance = audio();
  return instance ? <Binder player={instance} /> : null;
}

function Binder({ player: instance }: { player: AudioPlayer }) {
  const status = useAudioPlayerStatus(instance);
  const sync = useListening((state) => state.sync);
  useEffect(() => {
    sync(status);
  }, [status, sync]);
  return null;
}
