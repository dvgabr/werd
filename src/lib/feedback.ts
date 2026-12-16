import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { TasbeehCompletionVibe } from '../types';

/**
 * One place for touch feedback, shared by the tasbeeh counter and the adhkar
 * reader. Vibration does not exist in a browser, so web is a silent no-op.
 */
export function buzzDone(pattern: TasbeehCompletionVibe) {
  if (Platform.OS === 'web') return;
  try {
    switch (pattern) {
      case 'success':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        return;
      case 'strong':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        if (Platform.OS === 'android') Vibration.vibrate(160);
        return;
      case 'double':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        if (Platform.OS === 'android') Vibration.vibrate([0, 120, 110, 120]);
        else setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}), 180);
        return;
      case 'long':
      default:
        buzz('done');
    }
  } catch {
    // A device that refuses to vibrate must never block counting.
  }
}

export function buzz(kind: 'tap' | 'done') {
  if (Platform.OS === 'web') return;
  if (kind === 'done') {
    // A long single buzz at the target, like a physical tasbeeh; iOS gets the
    // richer success pattern instead because its vibration length is fixed.
    try {
      if (Platform.OS === 'android') Vibration.vibrate(400);
      else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      // Counting must continue even when the device refuses to vibrate.
    }
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
