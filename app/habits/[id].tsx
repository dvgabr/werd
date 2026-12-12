import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, SectionHeader } from '../../src/components/layout';
import { CategoryBar, Meter } from '../../src/components/Bars';
import { Button } from '../../src/components/controls';
import { DetailRow, Stat } from '../../src/components/Stat';
import { radius, space } from '../../src/theme';
import { recordsBetween } from '../../src/db/repositories';
import { addDays, dayKey, latinDigits, num, percentLabel } from '../../src/lib/format';
import {
  compareWeeks,
  completionPercent,
  habitCompletionRate,
  habitStreak,
  isScheduledOn,
  parseSchedule,
  TRACKING_LABEL_KEY,
  VERIFICATION_LABEL_KEY,
} from '../../src/lib/habits';
import type { Activity, DailyRecord } from '../../src/types';

/**
 * One habit in depth: its schedule, its real history and the numbers derived
 * from that history (Stage 4 §7.1). Nothing here is estimated: every figure
 * comes from saved daily records.
 */
export default function HabitDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const scheduleHistory = useStore((s) => s.scheduleHistory);
  const saveActivity = useStore((s) => s.saveActivity);
  const addActivity = useStore((s) => s.addActivity);
  const [rows, setRows] = useState<DailyRecord[] | null>(null);

  const habit: Activity | null = useMemo(() => activities.find((a) => a.id === params.id) ?? null, [activities, params.id]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const to = dayKey(new Date());
      const from = dayKey(addDays(new Date(), -120));
      const list = await recordsBetween(from, to);
      if (alive) setRows(list);
    })();
    return () => {
      alive = false;
    };
  }, [params.id]);

  const byDay = useMemo(() => {
    const map: Record<string, DailyRecord | undefined> = {};
    for (const r of rows ?? []) if (r.activityId === params.id) map[r.date] = r;
    return map;
  }, [rows, params.id]);

  const todayKey = dayKey(new Date());
  const fromKey = dayKey(addDays(new Date(), -89));

  const stats = useMemo(() => {
    if (!habit) return null;
    const streak = habitStreak({ activity: habit, records: byDay, todayKey, fromKey, history: scheduleHistory });
    const rate = habitCompletionRate({ activity: habit, records: byDay, fromKey, toKey: todayKey, history: scheduleHistory });
    const monthFrom = dayKey(addDays(new Date(), -29));
    const monthRate = habitCompletionRate({ activity: habit, records: byDay, fromKey: monthFrom, toKey: todayKey, history: scheduleHistory });
    const totalDone = Object.values(byDay).filter((r) => r && completionPercent(habit, r) >= 100).length;
    const weeks = compareWeeks({ activity: habit, records: byDay, todayKey, history: scheduleHistory });
    return { streak, rate, monthRate, totalDone, weeks };
  }, [habit, byDay, todayKey, fromKey, scheduleHistory]);

  const week = useMemo(() => {
    const out: { key: string; label: string; percent: number; scheduled: boolean }[] = [];
    const names = lang === 'ar' ? ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 6; i >= 0; i -= 1) {
      const d = addDays(new Date(), -i);
      const key = dayKey(d);
      out.push({
        key,
        label: names[d.getDay()],
        percent: habit ? completionPercent(habit, byDay[key]) : 0,
        scheduled: habit ? isScheduledOn(habit, key) : false,
      });
    }
    return out;
  }, [byDay, habit, lang]);

  const history = useMemo(() => {
    const out: { key: string; percent: number }[] = [];
    for (let i = 55; i >= 0; i -= 1) {
      const key = dayKey(addDays(new Date(), -i));
      out.push({ key, percent: habit ? completionPercent(habit, byDay[key]) : 0 });
    }
    return out;
  }, [byDay, habit]);

  if (!habit) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <PageHeader title={t('habits.title')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {t('habits.missing')}
          </T>
        </View>
      </View>
    );
  }

  const schedule = parseSchedule(habit);
  const scheduleText = (() => {
    if (schedule.kind === 'daily') return t('habit.schedDaily');
    if (schedule.kind === 'weekdays') {
      const names = lang === 'ar' ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return (schedule.weekdays ?? []).map((d) => names[d]).join(' · ');
    }
    if (schedule.kind === 'monthDays') return (schedule.monthDays ?? []).map((d) => latinDigits(String(d))).join(' · ');
    if (schedule.kind === 'weeklyTarget') return `${t('habit.schedWeekly')} ${num(schedule.perWeek ?? habit.target, lang)}`;
    if (schedule.kind === 'monthlyTarget') return `${t('habit.schedMonthly')} ${num(schedule.perMonth ?? habit.target, lang)}`;
    if (schedule.kind === 'once') return `${t('habit.schedOnce')} ${schedule.date ?? ''}`;
    return t('habit.schedDaily');
  })();

  const duplicate = async () => {
    const copy = await addActivity({
      ...habit,
      key: null,
      titleAr: `${habit.titleAr} (${t('habit.copySuffix')})`,
      titleEn: `${habit.titleEn} (copy)`,
      sortOrder: activities.length,
      archived: false,
      enabled: true,
    });
    router.replace(`/habits/${copy.id}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader
        title={habit.titleAr}
        subtitle={`${scheduleText} · ${t('habit.target')} ${latinDigits(String(habit.target))}`}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }}>
        <Card style={{ gap: space(3) }}>
          <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
              <Icon name="star" size={16} color={colors.primary} />
            </View>
            <T variant="tiny" weight="medium" color={colors.primary} style={{ flex: 1 }}>
              {t(VERIFICATION_LABEL_KEY[habit.verification ?? 'personal'])}
            </T>
            <T variant="tiny" color={colors.textFaint}>
              {scheduleText}
            </T>
          </View>
          <View style={[styles.statRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Stat label={t('habit.streakCurrent')} value={num(stats?.streak.current ?? 0, lang)} />
            <Stat label={t('habit.streakLongest')} value={num(stats?.streak.longest ?? 0, lang)} />
            <Stat label={t('habit.completedCount')} value={num(stats?.totalDone ?? 0, lang)} />
          </View>
          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {`${t('habit.completionRate')} · ${t('habit.last30')}: ${percentLabel(stats?.monthRate.percent ?? 0, lang)}`}
            </T>
            <Meter percent={stats?.monthRate.percent ?? 0} height={5} />
            <T variant="tiny" color={colors.textFaint}>
              {`${t('habit.avgCompletion')} · ${t('habit.last90')}: ${percentLabel(stats?.rate.averagePercent ?? 0, lang)}`}
            </T>
            <Meter percent={stats?.rate.averagePercent ?? 0} height={5} />
          </View>
          {(stats?.streak.missing ?? 0) > 0 || (stats?.streak.incomplete ?? 0) > 0 ? (
            <T variant="tiny" color={colors.textFaint}>
              {`${t('habit.missingDays')}: ${num(stats?.streak.missing ?? 0, lang)} · ${t('habit.incompleteDays')}: ${num(stats?.streak.incomplete ?? 0, lang)}`}
            </T>
          ) : null}
        </Card>

        <View>
          <SectionHeader title={t('habit.compareTitle')} />
          <Card style={{ gap: space(3) }}>
            <View style={[styles.statRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Stat label={t('habit.thisWeek')} value={percentLabel(stats?.weeks.thisWeek.percent ?? 0, lang)} />
              <Stat label={t('habit.lastWeek')} value={percentLabel(stats?.weeks.lastWeek.percent ?? 0, lang)} />
              <Stat
                label={t('habit.change')}
                value={`${(stats?.weeks.delta ?? 0) > 0 ? '+' : ''}${latinDigits(String(stats?.weeks.delta ?? 0))}`}
                danger={(stats?.weeks.delta ?? 0) < 0}
              />
            </View>
            <T variant="tiny" color={colors.textFaint}>
              {t('habit.compareHint')}
            </T>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('habit.week')} />
          <Card>
            <View style={{ gap: space(2.5) }}>
              {week.map((d) =>
                d.scheduled ? (
                  <CategoryBar key={d.key} label={d.label} percent={d.percent} right={percentLabel(d.percent, lang)} />
                ) : (
                  <View key={d.key} style={[styles.unscheduled, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                      {d.label}
                    </T>
                    <T variant="tiny" color={colors.textFaint}>
                      {`${t('habit.notScheduled')} · —`}
                    </T>
                  </View>
                ),
              )}
            </View>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('habit.history')} />
          <Card style={{ gap: space(3) }}>
            <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {history.map((d) => (
                <View
                  key={d.key}
                  accessibilityLabel={`${d.key} ${d.percent}%`}
                  style={[
                    styles.cell,
                    {
                      backgroundColor:
                        d.percent >= 100 ? colors.primary : d.percent > 0 ? colors.primary : byDay[d.key] ? colors.surfaceAlt : colors.surfaceAlt,
                      opacity: d.percent >= 100 ? 1 : d.percent > 0 ? 0.55 : 1,
                      borderColor: colors.border,
                    },
                  ]}
                />
              ))}
            </View>
            <T variant="tiny" color={colors.textFaint}>
              {t('habit.historyHint')}
            </T>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('habit.details')} />
          <Card style={{ gap: space(2.5) }}>
            <DetailRow label={t('habit.tracking')} value={t(TRACKING_LABEL_KEY[habit.tracking])} />
            <DetailRow label={t('habit.target')} value={`${latinDigits(String(habit.target))} ${(lang === 'ar' ? habit.unitAr : habit.unitEn) ?? ''}`.trim()} />
            <DetailRow label={t('habit.schedule')} value={scheduleText} />
            <DetailRow label={t('habit.startedAt')} value={habit.startDate ?? habit.createdAt.slice(0, 10)} />
            {habit.endDate ? <DetailRow label={t('habit.endsAt')} value={habit.endDate} /> : null}
            <DetailRow label={t('habit.status')} value={habit.paused ? t('habit.pausedLabel') : t('habit.activeLabel')} />
          </Card>
        </View>

        <View style={{ gap: space(3) }}>
          <Button
            label={habit.paused ? t('habit.resume') : t('habit.pause')}
            variant="ghost"
            onPress={() => saveActivity({ ...habit, paused: !habit.paused })}
          />
          <Button label={t('habit.duplicate')} variant="ghost" onPress={duplicate} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space(2) },
  badge: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statRow: { alignItems: 'flex-end', gap: space(3) },
  grid: { flexWrap: 'wrap', gap: 4, borderRadius: radius.md },
  unscheduled: { alignItems: 'center', gap: space(2), paddingVertical: space(1), opacity: 0.55 },
  cell: { width: 14, height: 14, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
});
