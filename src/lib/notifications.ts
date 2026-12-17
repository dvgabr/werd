import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { Activity, Reminder, Routine, Settings } from '../types';
import { MAX_SCHEDULED, planAllReminders } from './reminder-plan';
import { saveSettingsPatch } from '../db/repositories';

const supported = Platform.OS !== 'web';
const CHANNEL = 'wird';

export { MAX_SCHEDULED } from './reminder-plan';

export type PermState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/**
 * What the OS says about notification permission right now. On web there is no
 * notification permission to hold, so this reports 'unsupported' instead of
 * pretending the app can or cannot deliver.
 */
export async function getPermissionState(): Promise<PermState> {
  if (!supported) return 'unsupported';
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    if (p.canAskAgain === false) return 'denied';
    return p.status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'unsupported';
  }
}

/** Ask the OS once. After a refusal the OS itself stops offering the dialog. */
export async function requestPermission(): Promise<PermState> {
  if (!supported) return 'unsupported';
  try {
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.granted) return 'granted';
    return asked.canAskAgain === false ? 'denied' : 'undetermined';
  } catch {
    return 'unsupported';
  }
}

export type ExactAlarmState = 'granted' | 'denied' | 'unsupported';

/**
 * Whether Android will fire a scheduled reminder exactly on time. iOS and the
 * web have no such permission, so they report 'unsupported' rather than a
 * 'granted' that means nothing there.
 */
export async function getExactAlarmState(): Promise<ExactAlarmState> {
  if (Platform.OS !== 'android') return 'unsupported';
  try {
    const res = await Notifications.getExactAlarmPermissionsAsync();
    return res.granted ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/**
 * Opens the Android screen where exact alarms are allowed and reports the state
 * on return. If this build never declared the permission the call rejects, so
 * the app's own settings page is opened instead of doing nothing.
 */
export async function requestExactAlarm(): Promise<ExactAlarmState> {
  if (Platform.OS !== 'android') return 'unsupported';
  try {
    await Notifications.requestExactAlarmPermissionsAsync();
  } catch {
    openSystemSettings();
  }
  return getExactAlarmState();
}

export function openSystemSettings(): void {
  Linking.openSettings().catch(() => {});
}

export async function ensurePermission(): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'ورد',
      // expo-notifications re-exports this enum through a barrel, which the
      // import/namespace rule cannot resolve; it exists at runtime.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function scheduleAt(at: Date, title: string, body: string): Promise<void> {
  if (at.getTime() <= Date.now()) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
}

export const ACTIVITY_CATEGORY = 'activity';

/** Action buttons shown on an activity reminder: mark done, or push it an hour. */
export async function ensureActivityCategory(lang: 'ar' | 'en'): Promise<void> {
  if (!supported) return;
  try {
    await Notifications.setNotificationCategoryAsync(ACTIVITY_CATEGORY, [
      { identifier: 'done', buttonTitle: lang === 'ar' ? 'تم' : 'Done', options: { opensAppToForeground: false } },
      { identifier: 'snooze', buttonTitle: lang === 'ar' ? 'بعد ساعة' : 'Snooze 1h', options: { opensAppToForeground: false } },
    ]);
  } catch {
    // categories are a nicety; reminders still fire without them
  }
}

const WEEKDAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function reminderDaysLabel(days: string | null, lang: 'ar' | 'en'): string {
  if (!days) return lang === 'ar' ? 'كل يوم' : 'Every day';
  const list = days.split(',').map((d) => Number(d.trim())).filter((n) => !Number.isNaN(n));
  if (!list.length) return lang === 'ar' ? 'كل يوم' : 'Every day';
  if (lang === 'ar') return list.map((d) => WEEKDAY_AR[d] ?? '').join('، ');
  return list.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d] ?? '').join(', ');
}

export type ScheduleResult = {
  /** Notifications actually scheduled now. */
  count: number;
  /** Reminders the plan wanted but the ceiling did not allow. */
  skipped: number;
  permission: PermState;
  at: string;
};

/** What the OS currently holds, for the diagnostics line in notification settings. */
export async function getScheduledCount(): Promise<number | null> {
  if (!supported) return null;
  try {
    return (await Notifications.getAllScheduledNotificationsAsync()).length;
  } catch {
    return null;
  }
}

/**
 * The only place that schedules notifications. It cancels first, then writes the
 * plan from lib/reminder-plan, so what the OS holds is exactly what the plan says:
 * no duplicates, no leftovers from an earlier schedule, and nothing computed for
 * a previous timezone.
 *
 * `ask` is only true when the user just turned notifications on; the app never
 * opens the system permission dialog by itself at launch.
 */
export async function rescheduleAll(
  settings: Settings,
  reminders: Reminder[] = [],
  activities: Activity[] = [],
  routines: Routine[] = [],
  opts: { ask?: boolean } = {},
): Promise<ScheduleResult> {
  const at = new Date().toISOString();
  if (!supported) return { count: 0, skipped: 0, permission: 'unsupported', at };

  if (!settings.notifications) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await saveSettingsPatch({ notifScheduledCount: 0, notifLastRun: at, notifSkipped: 0 });
    return { count: 0, skipped: 0, permission: await getPermissionState(), at };
  }

  const permission = opts.ask ? ((await ensurePermission()) ? 'granted' : await getPermissionState()) : await getPermissionState();
  if (permission !== 'granted') {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await saveSettingsPatch({ notifScheduledCount: 0, notifLastRun: at, notifSkipped: 0 });
    return { count: 0, skipped: 0, permission, at };
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  const plan = planAllReminders({ settings, reminders, activities, routines, from: new Date() });
  const lang: 'ar' | 'en' = settings.lang === 'ar' ? 'ar' : 'en';
  if (plan.some((p) => p.activityId)) await ensureActivityCategory(lang);

  let count = 0;
  for (const item of plan.slice(0, MAX_SCHEDULED)) {
    if (item.activityId) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          categoryIdentifier: ACTIVITY_CATEGORY,
          data: { activityId: item.activityId },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: CHANNEL },
      });
    } else if (item.href) {
      await Notifications.scheduleNotificationAsync({
        content: { title: item.title, body: item.body, data: { href: item.href } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: CHANNEL },
      });
    } else {
      await scheduleAt(item.at, item.title, item.body);
    }
    count += 1;
  }

  const skipped = Math.max(0, plan.length - count);
  await saveSettingsPatch({ notifScheduledCount: count, notifLastRun: at, notifSkipped: skipped });
  return { count, skipped, permission, at };
}
