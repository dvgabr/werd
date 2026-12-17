import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useStore } from '../store';

const supported = Platform.OS !== 'web';
const CHANNEL = 'wird';

/**
 * Makes the action buttons on activity reminders real: "تم" marks the activity
 * done for today, "بعد ساعة" pushes the same reminder an hour. Also keeps
 * reminders visible while the app is open.
 */
export function attachNotificationActions(): () => void {
  if (!supported) return () => {};

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

  const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
    const data = response.notification.request.content.data as { activityId?: string; href?: string } | null;
    // A reminder that opens a screen (the Friday Kahf reminder opens the surah).
    if (data?.href) {
      try {
        router.push(data.href as Parameters<typeof router.push>[0]);
      } catch {
        // a dead route must not swallow the tap
      }
      return;
    }
    const activityId = data?.activityId;
    if (!activityId) return;
    const store = useStore.getState();

    if (response.actionIdentifier === 'done') {
      const activity = store.activities.find((a) => a.id === activityId);
      if (activity) await store.setActivityValue(activityId, activity.target);
      return;
    }

    if (response.actionIdentifier === 'snooze') {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: response.notification.request.content.title ?? '',
          body: response.notification.request.content.body ?? '',
          categoryIdentifier: response.notification.request.content.categoryIdentifier ?? undefined,
          data: { activityId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 3600,
          channelId: CHANNEL,
        },
      });
    }
  });

  return () => sub.remove();
}
