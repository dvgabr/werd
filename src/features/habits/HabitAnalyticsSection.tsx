import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Card, SectionHeader } from '../../components/layout';
import { CategoryBar } from '../../components/Bars';
import { space } from '../../theme';
import { recordsBetween } from '../../db/repositories';
import { addDays, dayKey, num, percentLabel } from '../../lib/format';
import { habitCompletionRate, habitStreak } from '../../lib/habits';
import type { Activity, DailyRecord } from '../../types';

/**
 * Habit performance over the last 30 days (Stage 4 §7.3). Rates come from the
 * saved daily records and follow each habit's own schedule, so days it was not
 * scheduled are never counted as misses.
 */
export function HabitAnalyticsSection() {
  const { colors } = useTheme();
  const { t, lang, rtl } = useI18n();
  const activities = useStore((s) => s.activities);
  const scheduleHistory = useStore((s) => s.scheduleHistory);
  const [rows, setRows] = useState<DailyRecord[] | null>(null);

  const todayKey = dayKey(new Date());
  const fromKey = dayKey(addDays(new Date(), -29));

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await recordsBetween(fromKey, todayKey);
      if (alive) setRows(list);
    })();
    return () => {
      alive = false;
    };
  }, [fromKey, todayKey]);

  const data = useMemo(() => {
    if (!rows) return [];
    const byActivity = new Map<string, Record<string, DailyRecord>>();
    for (const r of rows) {
      const bucket = byActivity.get(r.activityId) ?? {};
      bucket[r.date] = r;
      byActivity.set(r.activityId, bucket);
    }
    const tracked: Activity[] = activities.filter((a) => !a.archived && a.enabled);
    return tracked
      .map((activity) => {
        const records = byActivity.get(activity.id) ?? {};
        const rate = habitCompletionRate({ activity, records, fromKey, toKey: todayKey, history: scheduleHistory });
        const streak = habitStreak({ activity, records, todayKey, fromKey: dayKey(addDays(new Date(), -89)), history: scheduleHistory });
        return { activity, rate, streak };
      })
      .filter((x) => x.rate.scheduled > 0)
      .sort((a, b) => b.rate.percent - a.rate.percent)
      .slice(0, 8);
  }, [rows, activities, scheduleHistory, fromKey, todayKey]);

  return (
    <View>
      <SectionHeader title={t('habitAnalytics.title')} />
      <Card style={{ gap: space(3) }}>
        {data.length === 0 ? (
          <T variant="small" color={colors.textFaint}>
            {t('habitAnalytics.empty')}
          </T>
        ) : (
          data.map(({ activity, rate, streak }) => (
            <View key={activity.id} style={{ gap: space(1.5) }}>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) }}>
                <T variant="small" style={{ flex: 1 }} numberOfLines={1}>
                  {lang === 'ar' ? activity.titleAr : activity.titleEn}
                </T>
                <T variant="tiny" color={colors.textFaint}>
                  {`${num(streak.current, lang)} ${t('common.days')} · ${percentLabel(rate.percent, lang)}`}
                </T>
              </View>
              <CategoryBar
                label={t(`cat.${activity.category}`)}
                percent={rate.percent}
                right={`${num(rate.completed, lang)} / ${num(rate.scheduled, lang)}`}
              />
            </View>
          ))
        )}
        <T variant="tiny" color={colors.textFaint}>
          {t('habitAnalytics.hint')}
        </T>
      </Card>
    </View>
  );
}
