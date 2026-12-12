import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * One place for touch feedback, shared by the tasbeeh counter and the adhkar
 * reader. Vibration does not exist in a browser, so web is a silent no-op.
 */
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
