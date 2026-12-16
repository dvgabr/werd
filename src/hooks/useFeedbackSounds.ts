import { useEffect } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';

export type FeedbackSound = 'tick' | 'complete' | 'bell' | 'chime' | 'soft';

/**
 * The two bundled feedback sounds. Re-seeking to 0 lets rapid taps restart the
 * same short clip instead of waiting for the previous play to finish.
 */
export function useFeedbackSounds(): (sound: FeedbackSound) => Promise<void> {
  const tick = useAudioPlayer(require('../../assets/sounds/tick.wav'));
  const complete = useAudioPlayer(require('../../assets/sounds/complete.wav'));
  const bell = useAudioPlayer(require('../../assets/sounds/bell.wav'));
  const chime = useAudioPlayer(require('../../assets/sounds/chime.wav'));
  const soft = useAudioPlayer(require('../../assets/sounds/soft.wav'));

  // The ring/silent switch on iOS mutes anything played under the default audio
  // session, which made the tick and the completion chime silent for anyone with
  // the phone on silent. A tasbeeh is an alarm-like cue, so it asks to play in
  // silent mode, and mixes with whatever else is playing instead of stopping it.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  return async (sound) => {
    try {
      const player =
        sound === 'bell' ? bell : sound === 'chime' ? chime : sound === 'soft' ? soft : sound === 'complete' ? complete : tick;
      await player.seekTo(0);
      player.play();
    } catch {
      // A missing audio device must never block counting.
    }
  };
}
