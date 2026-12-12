import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { scheduleFor , PRAYER_KEYS } from './prayer';
import { addDays, dayKey, hhmm } from './format';
import { fastingKind } from './fasting';
import type { Activity, PrayerKey, Reminder, Routine, Settings } from '../types';
import { planFastingReminders, planRoutineReminders } from './reminder-plan';

const PRAYER_NAMES: Record<PrayerKey, { ar: string; en: string }> = {
  fajr: { ar: 'الفجر', en: 'Fajr' },
  dhuhr: { ar: 'الظهر', en: 'Dhuhr' },
  asr: { ar: 'العصر', en: 'Asr' },
  maghrib: { ar: 'المغرب', en: 'Maghrib' },
  isha: { ar: 'العشاء', en: 'Isha' },
};

const supported = Platform.OS !== 'web';
const CHANNEL = 'wird';

function inQuietHours(at: Date, start: string, end: string): boolean {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const minutes = at.getHours() * 60 + at.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? minutes >= s && minutes <= e : minutes >= s || minutes <= e;
}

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

export async function rescheduleAll(
  settings: Settings,
  reminders: Reminder[] = [],
  activities: Activity[] = [],
  routines: Routine[] = [],
): Promise<number> {
  if (!supported || !settings.notifications) {
    if (supported) await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
  const ok = await ensurePermission();
  if (!ok) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();

  let count = 0;
  const now = new Date();
  if (settings.prayerReminders) {
    for (let d = 0; d < 7; d += 1) {
      const day = addDays(now, d);
      const times = scheduleFor(day, settings);
      for (const key of PRAYER_KEYS) {
        const at = times[key];
        const name = PRAYER_NAMES[key][settings.lang === 'ar' ? 'ar' : 'en'];
        if (!inQuietHours(at, settings.quietStart, settings.quietEnd)) {
          await scheduleAt(at, settings.lang === 'ar' ? `حان وقت ${name}` : `Time for ${name}`, settings.lang === 'ar' ? 'الله أكبر' : 'Allahu Akbar');
          count += 1;
        }
        if (settings.beforePrayerReminder) {
          const before = new Date(at.getTime() - 20 * 60000);
          if (!inQuietHours(before, settings.quietStart, settings.quietEnd)) {
            await scheduleAt(
              before,
              settings.lang === 'ar' ? `باقي ٢٠ دقيقة على ${name}` : `20 minutes to ${name}`,
              settings.lang === 'ar' ? 'استعد للصلاة' : 'Get ready for prayer',
            );
            count += 1;
          }
        }
      }
    }
  }

  if (settings.adhkarReminders) {
    const times = scheduleFor(now, settings);
    const morning = new Date(times.fajr.getTime() + 45 * 60000);
    const evening = new Date(times.asr.getTime() + 30 * 60000);
    if (!inQuietHours(morning, settings.quietStart, settings.quietEnd)) {
      await scheduleAt(morning, settings.lang === 'ar' ? 'أذكار الصباح' : 'Morning adhkar', settings.lang === 'ar' ? 'وقت الورد' : 'Time for your adhkar');
      count += 1;
    }
    if (!inQuietHours(evening, settings.quietStart, settings.quietEnd)) {
      await scheduleAt(evening, settings.lang === 'ar' ? 'أذكار المساء' : 'Evening adhkar', settings.lang === 'ar' ? 'وقت الورد' : 'Time for your adhkar');
      count += 1;
    }
  }

  if (settings.wirdReminder) {
    const at = new Date(now);
    at.setHours(20, 0, 0, 0);
    if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
    if (!inQuietHours(at, settings.quietStart, settings.quietEnd)) {
      await scheduleAt(at, settings.lang === 'ar' ? 'ورد القرآن' : 'Quran portion', settings.lang === 'ar' ? 'اقرأ وردك اليومي' : 'Read your daily portion');
      count += 1;
    }
  }

  if (settings.dailySummary) {
    const at = new Date(now);
    at.setHours(21, 30, 0, 0);
    if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
    if (!inQuietHours(at, settings.quietStart, settings.quietEnd)) {
      await scheduleAt(at, settings.lang === 'ar' ? 'ملخص يومك' : 'Your day', settings.lang === 'ar' ? 'شوف إنجازك النهاردة' : 'See how today went');
      count += 1;
    }
  }

  if (settings.fastingReminder) {
    for (let d = 0; d < 8; d += 1) {
      const tomorrow = addDays(now, d + 1);
      if (fastingKind(tomorrow, settings.hijriOffset) === 'none') continue;
      const at = addDays(now, d);
      at.setHours(20, 30, 0, 0);
      if (at.getTime() <= Date.now()) continue;
      if (inQuietHours(at, settings.quietStart, settings.quietEnd)) continue;
      await scheduleAt(
        at,
        settings.lang === 'ar' ? 'صيام بكرة' : 'Fasting tomorrow',
        settings.lang === 'ar' ? 'بكرة يوم صيام نافلة — النية من الليل' : 'Tomorrow is a voluntary fast — intend it tonight',
      );
      count += 1;
    }
  }
  if (reminders.length && activities.length) {
    await ensureActivityCategory(settings.lang);
    const byId = new Map(activities.map((a) => [a.id, a]));
    for (const r of reminders) {
      if (!r.enabled) continue;
      const act = byId.get(r.activityId);
      if (!act || !act.enabled || act.archived) continue;
      const [hh, mm] = r.time.split(':').map(Number);
      if (Number.isNaN(hh) || Number.isNaN(mm)) continue;
      const days = r.days ? r.days.split(',').map((d) => Number(d.trim())) : null;
      for (let d = 0; d < 7; d += 1) {
        const day = addDays(now, d);
        if (days && days.length && !days.includes(day.getDay())) continue;
        const at = new Date(day);
        at.setHours(hh, mm, 0, 0);
        if (at.getTime() <= Date.now()) continue;
        if (inQuietHours(at, settings.quietStart, settings.quietEnd)) continue;
        const title = settings.lang === 'ar' ? act.titleAr : act.titleEn;
        const body =
          settings.lang === 'ar'
            ? act.tracking === 'boolean'
              ? 'لم تسجّله النهاردة — دقيقة واحدة تكفي'
              : `هدفك ${act.target}${act.unitAr ? ` ${act.unitAr}` : ''}`
            : act.tracking === 'boolean'
              ? 'Not recorded today — one tap is enough'
              : `Today's target: ${act.target}`;
        await Notifications.scheduleNotificationAsync({
          content: { title, body, categoryIdentifier: ACTIVITY_CATEGORY, data: { activityId: act.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
        });
        count += 1;
      }
    }
  }

  // Stage 4: routine reminders and the evening-before fasting reminder. Both are
  // planned from the same schedules the screens use, so they cannot drift.
  const lang = settings.lang === 'ar' ? 'ar' : 'en';
  for (const planned of planRoutineReminders({ routines, lang, from: now, days: 7 })) {
    if (inQuietHours(planned.at, settings.quietStart, settings.quietEnd)) continue;
    await scheduleAt(planned.at, planned.title, planned.body);
    count += 1;
  }
  for (const planned of planFastingReminders({ settings, lang, from: now })) {
    if (inQuietHours(planned.at, settings.quietStart, settings.quietEnd)) continue;
    await scheduleAt(planned.at, planned.title, planned.body);
    count += 1;
  }

  return count;
}
