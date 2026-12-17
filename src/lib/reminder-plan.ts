import type { Activity, PrayerKey, Reminder, Routine, Settings } from '../types';
import { addDays } from './format';
import { fastingKind } from './fasting';
import { routineActiveDays } from './routines';
import { PRAYER_KEYS, scheduleFor } from './prayer';
import { isOfferedNow, type RamadanClock } from './sunnah';

/**
 * Reminder planning (Stage 4 §8), kept pure so it can be tested without the OS
 * notification layer. The plan says what *should* be scheduled; delivery still
 * depends on the device's permission and battery settings, which the app cannot
 * promise.
 */

export type PlannedReminder = {
  /** Stable key so the same reminder is never scheduled twice. */
  key: string;
  kind: 'prayer' | 'before' | 'salawat' | 'kahf' | 'adhkar' | 'wird' | 'summary' | 'habit' | 'routine' | 'fasting';
  title: string;
  body: string;
  at: Date;
  /** Set on activity reminders, so the notification's buttons know what to mark. */
  activityId?: string;
  /** Where a tap on the notification should take him, for reminders that open a screen. */
  href?: string;
};

/** True when the clock is inside the quiet window; `start > end` means it wraps midnight. */
export function inQuietHours(at: Date, start: string, end: string): boolean {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => !Number.isFinite(n))) return false;
  const minutes = at.getHours() * 60 + at.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? minutes >= s && minutes <= e : minutes >= s || minutes <= e;
}

const DAY = 86400000;

function atTime(day: Date, time: string): Date | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  const out = new Date(day);
  out.setHours(hours, minutes, 0, 0);
  return out;
}

/** Where the Friday Kahf reminder opens. */
export const KAHF_HREF = '/tafsir/surah/18';
/** How long after Friday's Fajr the Kahf reminder lands. */
export const KAHF_DELAY_MIN = 60;

/**
 * One reminder a week, on Friday only, to read Surat Al-Kahf. It is planned over
 * a fortnight so the next Friday is always in the list even late in the week,
 * and it never lands on any other day.
 */
export function planKahfReminders(args: {
  settings: Settings;
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
}): PlannedReminder[] {
  const { settings, lang, from, days = 14 } = args;
  if (!settings.kahfReminder) return [];
  const out: PlannedReminder[] = [];
  for (let d = 0; d < days; d += 1) {
    const day = addDays(from, d);
    if (day.getDay() !== 5) continue; // Friday only
    out.push({
      key: `kahf:${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`,
      kind: 'kahf',
      at: new Date(scheduleFor(day, settings).fajr.getTime() + KAHF_DELAY_MIN * 60000),
      href: KAHF_HREF,
      title: lang === 'ar' ? 'سورة الكهف' : 'Surat Al-Kahf',
      body: lang === 'ar' ? 'النهاردة جمعة — اقرأ سورة الكهف' : 'It is Friday — read Surat Al-Kahf',
    });
  }
  return out;
}

/** How long after the adhan the salawat reminder lands. */
export const SALAWAT_DELAY_MIN = 15;

/**
 * One salawat reminder after each of the five prayers, on the same prayer times
 * the rest of the app uses. The setting is the user's: with it off, or with
 * notifications off (planAllReminders is only reached when they are on), nothing
 * is planned here at all.
 */
export function planSalawatReminders(args: {
  settings: Settings;
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
}): PlannedReminder[] {
  const { settings, lang, from, days = PRAYER_DAYS } = args;
  if (!settings.salawatReminders) return [];
  const out: PlannedReminder[] = [];
  for (let d = 0; d < days; d += 1) {
    const day = addDays(from, d);
    const times = scheduleFor(day, settings);
    for (const key of PRAYER_KEYS) {
      const name = PRAYER_NAMES[key][lang];
      out.push({
        key: `salawat:${key}:${d}`,
        kind: 'salawat',
        at: new Date(times[key].getTime() + SALAWAT_DELAY_MIN * 60000),
        title: lang === 'ar' ? 'اللهم صلِّ على محمد ﷺ' : 'Blessings on the Prophet',
        body: lang === 'ar' ? `بعد صلاة ${name} — صلِّ على النبي` : `After ${name} — send blessings on the Prophet`,
      });
    }
  }
  return out;
}

export function planHabitReminders(args: {
  activities: Activity[];
  reminderTimes: Record<string, string>;
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
  clock?: RamadanClock;
}): PlannedReminder[] {
  const { activities, reminderTimes, lang, from, days = 7, clock = {} } = args;
  const out: PlannedReminder[] = [];
  for (const activity of activities) {
    if (activity.archived || !activity.enabled) continue;
    const time = reminderTimes[activity.id];
    if (!time) continue;
    for (let d = 0; d < days; d += 1) {
      const day = addDays(from, d);
      const at = atTime(day, time);
      if (!at || at.getTime() <= from.getTime()) continue;
      if (!isOfferedNow(activity, at, clock)) continue;
      out.push({
        key: `habit:${activity.id}:${d}`,
        kind: 'habit',
        title: lang === 'ar' ? activity.titleAr : activity.titleEn,
        body: lang === 'ar' ? 'وقت العادة' : 'Time for your habit',
        at,
      });
    }
  }
  return out;
}

export function planRoutineReminders(args: {
  routines: Routine[];
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
}): PlannedReminder[] {
  const { routines, lang, from, days = 7 } = args;
  const out: PlannedReminder[] = [];
  for (const routine of routines) {
    if (!routine.enabled || !routine.reminderTime) continue;
    const allowed = routineActiveDays(routine);
    for (let d = 0; d < days; d += 1) {
      const day = addDays(from, d);
      if (allowed && !allowed.includes(day.getDay())) continue;
      const at = atTime(day, routine.reminderTime);
      if (!at || at.getTime() <= from.getTime()) continue;
      out.push({
        key: `routine:${routine.id}:${d}`,
        kind: 'routine',
        title: lang === 'ar' ? routine.nameAr : routine.nameEn || routine.nameAr,
        body: lang === 'ar' ? 'وقت الروتين' : 'Time for your routine',
        at,
      });
    }
  }
  return out;
}

/**
 * One reminder the evening before a recommended voluntary fast. It only ever
 * fires for days the app's own calculated calendar marks as recommended, and it
 * never claims the day is confirmed.
 */
export function planFastingReminders(args: {
  settings: Pick<Settings, 'hijriOffset' | 'fastingReminder' | 'quietStart' | 'quietEnd'>;
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
  eveningHour?: number;
}): PlannedReminder[] {
  const { settings, lang, from, days = 14, eveningHour = 20 } = args;
  if (!settings.fastingReminder) return [];
  const out: PlannedReminder[] = [];
  for (let d = 1; d <= days; d += 1) {
    const target = addDays(from, d);
    const kind = fastingKind(target, settings.hijriOffset);
    if (kind === 'none') continue;
    const at = new Date(target.getTime() - DAY);
    at.setHours(eveningHour, 0, 0, 0);
    if (at.getTime() <= from.getTime()) continue;
    out.push({
      key: `fasting:${target.getFullYear()}-${target.getMonth() + 1}-${target.getDate()}`,
      kind: 'fasting',
      title: lang === 'ar' ? 'صيام بكرة' : 'Fasting tomorrow',
      body: lang === 'ar' ? 'بكرة يوم مُستحب للصوم (تقويم محسوب)' : 'Tomorrow is a recommended fast day (calculated calendar)',
      at,
    });
  }
  return out;
}

/* ----------------------------- the whole plan ------------------------------ */
/**
 * Every reminder the app wants to schedule, in one pure function (Stage 6 §9).
 *
 * The plan is the single source of truth for notifications: the OS layer only
 * executes it. That is what keeps a reminder from being planned twice (the old
 * code scheduled the fasting reminder from two places), and it lets the tests
 * count exactly what a day would produce without a device.
 */
export const PRAYER_DAYS = 2;

/**
 * Hard ceiling below the iOS limit of 64 pending local notifications. iOS keeps
 * only the soonest 64 and drops the rest without telling the app, so the plan is
 * capped and the diagnostics line reports how many were held back.
 */
export const MAX_SCHEDULED = 60;
export const HABIT_DAYS = 7;

const PRAYER_NAMES: Record<PrayerKey, { ar: string; en: string }> = {
  fajr: { ar: 'الفجر', en: 'Fajr' },
  dhuhr: { ar: 'الظهر', en: 'Dhuhr' },
  asr: { ar: 'العصر', en: 'Asr' },
  maghrib: { ar: 'المغرب', en: 'Maghrib' },
  isha: { ar: 'العشاء', en: 'Isha' },
};

export function planAllReminders(args: {
  settings: Settings;
  reminders?: Reminder[];
  activities?: Activity[];
  routines?: Routine[];
  from: Date;
}): PlannedReminder[] {
  const { settings, reminders = [], activities = [], routines = [], from } = args;
  const lang: 'ar' | 'en' = settings.lang === 'ar' ? 'ar' : 'en';
  const items: PlannedReminder[] = [];

  if (settings.prayerReminders) {
    for (let d = 0; d < PRAYER_DAYS; d += 1) {
      const day = addDays(from, d);
      const times = scheduleFor(day, settings);
      for (const key of PRAYER_KEYS) {
        const at = times[key];
        const name = PRAYER_NAMES[key][lang];
        items.push({
          key: `prayer:${key}:${d}`,
          kind: 'prayer',
          at,
          title: lang === 'ar' ? `حان وقت ${name}` : `Time for ${name}`,
          body: lang === 'ar' ? 'الله أكبر' : 'Allahu Akbar',
        });
        if (settings.beforePrayerReminder) {
          items.push({
            key: `before:${key}:${d}`,
            kind: 'before',
            at: new Date(at.getTime() - 20 * 60000),
            title: lang === 'ar' ? `باقي ٢٠ دقيقة على ${name}` : `20 minutes to ${name}`,
            body: lang === 'ar' ? 'استعد للصلاة' : 'Get ready for prayer',
          });
        }
      }
    }
  }

  items.push(...planSalawatReminders({ settings, lang, from, days: PRAYER_DAYS }));
  items.push(...planKahfReminders({ settings, lang, from }));

  if (settings.adhkarReminders) {
    const times = scheduleFor(from, settings);
    items.push({
      key: 'adhkar:morning',
      kind: 'adhkar',
      at: new Date(times.fajr.getTime() + 45 * 60000),
      title: lang === 'ar' ? 'أذكار الصباح' : 'Morning adhkar',
      body: lang === 'ar' ? 'وقت الورد' : 'Time for your adhkar',
    });
    items.push({
      key: 'adhkar:evening',
      kind: 'adhkar',
      at: new Date(times.asr.getTime() + 30 * 60000),
      title: lang === 'ar' ? 'أذكار المساء' : 'Evening adhkar',
      body: lang === 'ar' ? 'وقت الورد' : 'Time for your adhkar',
    });
  }

  if (settings.wirdReminder) {
    const at = new Date(from);
    at.setHours(20, 0, 0, 0);
    if (at.getTime() <= from.getTime()) at.setDate(at.getDate() + 1);
    items.push({
      key: 'wird',
      kind: 'wird',
      at,
      title: lang === 'ar' ? 'ورد القرآن' : 'Quran portion',
      body: lang === 'ar' ? 'اقرأ وردك اليومي' : 'Read your daily portion',
    });
  }

  if (settings.dailySummary) {
    const at = new Date(from);
    at.setHours(21, 30, 0, 0);
    if (at.getTime() <= from.getTime()) at.setDate(at.getDate() + 1);
    items.push({
      key: 'summary',
      kind: 'summary',
      at,
      title: lang === 'ar' ? 'ملخص يومك' : 'Your day',
      body: lang === 'ar' ? 'شوف إنجازك النهاردة' : 'See how today went',
    });
  }

  const byId = new Map(activities.map((a) => [a.id, a]));
  for (const reminder of reminders) {
    if (!reminder.enabled) continue;
    const activity = byId.get(reminder.activityId);
    if (!activity || !activity.enabled || activity.archived) continue;
    const [hh, mm] = reminder.time.split(':').map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh > 23 || mm > 59) continue;
    const days = reminder.days ? reminder.days.split(',').map((d) => Number(d.trim())) : null;
    for (let d = 0; d < HABIT_DAYS; d += 1) {
      const day = addDays(from, d);
      if (days && days.length && !days.includes(day.getDay())) continue;
      const at = new Date(day);
      at.setHours(hh, mm, 0, 0);
      if (!isOfferedNow(activity, at, settings)) continue;
      items.push({
        key: `habit:${activity.id}:${d}`,
        kind: 'habit',
        at,
        activityId: activity.id,
        title: lang === 'ar' ? activity.titleAr : activity.titleEn,
        body:
          lang === 'ar'
            ? activity.tracking === 'boolean'
              ? 'لم تسجّله النهاردة — دقيقة واحدة تكفي'
              : `هدفك ${activity.target}${activity.unitAr ? ` ${activity.unitAr}` : ''}`
            : activity.tracking === 'boolean'
              ? 'Not recorded today — one tap is enough'
              : `Today's target: ${activity.target}`,
      });
    }
  }

  items.push(...planRoutineReminders({ routines, lang, from, days: HABIT_DAYS }));
  items.push(...planFastingReminders({ settings, lang, from }));

  // One entry per key, never in the past, and never inside quiet hours.
  const seen = new Set<string>();
  const clean: PlannedReminder[] = [];
  for (const item of items) {
    if (seen.has(item.key)) continue;
    if (item.at.getTime() <= from.getTime()) continue;
    if (inQuietHours(item.at, settings.quietStart, settings.quietEnd)) continue;
    seen.add(item.key);
    clean.push(item);
  }
  return clean.sort((a, b) => a.at.getTime() - b.at.getTime());
}
