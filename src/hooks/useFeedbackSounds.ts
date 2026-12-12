import { useAudioPlayer } from 'expo-audio';

export type FeedbackSound = 'tick' | 'complete';

/**
 * The two bundled feedback sounds. Re-seeking to 0 lets rapid taps restart the
 * same short clip instead of waiting for the previous play to finish.
 */
export function useFeedbackSounds(): (sound: FeedbackSound) => Promise<void> {
  const tick = useAudioPlayer(require('../../assets/sounds/tick.wav'));
  const complete = useAudioPlayer(require('../../assets/sounds/complete.wav'));

  return async (sound) => {
    try {
      const player = sound === 'complete' ? complete : tick;
      await player.seekTo(0);
      player.play();
    } catch {
      // A missing audio device must never block counting.
    }
  };
}
