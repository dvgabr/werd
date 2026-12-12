import { recordsBetween } from '../db/repositories';
import type { Activity, DailyRecord, Lang, ScheduleHistoryEntry } from '../types';
import { addDays, dayKey } from './format';
import { habitCompletionRate, habitStreak } from './habits';

/**
 * Plain-text habit report, ready to save or share (Stage 5). Every line is read
 * from saved records over the last `days` days; nothing is estimated.
 */
export async function buildHabitsReport(args: {
  activities: Activity[];
  scheduleHistory: ScheduleHistoryEntry[];
  days?: number;
  lang?: Lang;
}): Promise<string> {
  const { activities, scheduleHistory, days = 30, lang = 'ar' } = args;
  const today = new Date();
  const toKey = dayKey(today);
  const fromKey = dayKey(addDays(today, -(days - 1)));
  const rows: DailyRecord[] = await recordsBetween(fromKey, toKey);

  const byActivity = new Map<string, Record<string, DailyRecord>>();
  for (const r of rows) {
    const bucket = byActivity.get(r.activityId) ?? {};
    bucket[r.date] = r;
    byActivity.set(r.activityId, bucket);
  }

  const tracked = activities.filter((a) => !a.archived);
  const lines: string[] = [];
  lines.push(lang === 'ar' ? 'تقرير العادات' : 'Habits report');
  lines.push(
    lang === 'ar' ? `الفترة: آخر ${days} يوم (${fromKey} إلى ${toKey})` : `Period: last ${days} days (${fromKey} to ${toKey})`,
  );
  lines.push('');
  lines.push(lang === 'ar' ? `عدد العادات المتتبَّعة: ${tracked.length}` : `Tracked habits: ${tracked.length}`);
  lines.push('');

  for (const activity of tracked) {
    const records = byActivity.get(activity.id) ?? {};
    const rate = habitCompletionRate({ activity, records, fromKey, toKey, history: scheduleHistory });
    const streak = habitStreak({ activity, records, todayKey: toKey, fromKey: dayKey(addDays(today, -89)), history: scheduleHistory });
    const name = lang === 'ar' ? activity.titleAr : activity.titleEn;
    lines.push(name);
    lines.push(
      lang === 'ar'
        ? `  الأيام المجدولة: ${rate.scheduled} · المكتملة: ${rate.completed} · النسبة: ${rate.percent}%`
        : `  Scheduled: ${rate.scheduled} · Completed: ${rate.completed} · Rate: ${rate.percent}%`,
    );
    lines.push(
      lang === 'ar'
        ? `  السلسلة الحالية: ${streak.current} · أطول سلسلة: ${streak.longest} · بدون سجل: ${streak.missing} · لم تكتمل: ${streak.incomplete}`
        : `  Current streak: ${streak.current} · Longest: ${streak.longest} · Missing: ${streak.missing} · Incomplete: ${streak.incomplete}`,
    );
    lines.push('');
  }

  lines.push(lang === 'ar' ? 'كل البيانات من سجلاتك المحفوظة على الجهاز.' : 'All figures come from the records saved on this device.');
  return lines.join('\n');
}
