import type { Activity, Routine, Settings } from '../types';
import { addDays } from './format';
import { fastingKind } from './fasting';
import { routineActiveDays } from './routines';

/**
 * Reminder planning (Stage 4 §8), kept pure so it can be tested without the OS
 * notification layer. The plan says what *should* be scheduled; delivery still
 * depends on the device's permission and battery settings, which the app cannot
 * promise.
 */

export type PlannedReminder = {
  /** Stable key so the same reminder is never scheduled twice. */
  key: string;
  kind: 'habit' | 'routine' | 'fasting';
  title: string;
  body: string;
  at: Date;
};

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

export function planHabitReminders(args: {
  activities: Activity[];
  reminderTimes: Record<string, string>;
  lang: 'ar' | 'en';
  from: Date;
  days?: number;
}): PlannedReminder[] {
  const { activities, reminderTimes, lang, from, days = 7 } = args;
  const out: PlannedReminder[] = [];
  for (const activity of activities) {
    if (activity.archived || !activity.enabled) continue;
    const time = reminderTimes[activity.id];
    if (!time) continue;
    for (let d = 0; d < days; d += 1) {
      const day = addDays(from, d);
      const at = atTime(day, time);
      if (!at || at.getTime() <= from.getTime()) continue;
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
