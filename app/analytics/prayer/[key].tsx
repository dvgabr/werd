import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Card, EmptyState, PageHeader, Screen, SectionHeader } from '../../../src/components/layout';
import { Meter } from '../../../src/components/Bars';
import { Stat } from '../../../src/components/Stat';
import { StackedBar } from '../../../src/components/charts/StackedBar';
import { PeriodBar } from '../../../src/features/analytics/PeriodBar';
import { space } from '../../../src/theme';
import { prayersBetween } from '../../../src/db/repositories';
import { resolvePeriod, type PeriodPreset } from '../../../src/lib/analytics';
import { PRAYER_KEYS } from '../../../src/lib/prayer';
import { dayKey, dayLabel, percentLabel, rangeLabel } from '../../../src/lib/format';
import { useStore } from '../../../src/store';
import type { PrayerKey, PrayerRecord } from '../../../src/types';

const PAGE = 30;

const STATUS_KEY: Record<string, string> = {
  ontime: 'analytics.prayer.onTime',
  late: 'analytics.prayer.late',
  missed: 'analytics.prayer.missed',
  none: 'analytics.unrecorded',
};

/**
 * One prayer, its numbers for the chosen period, and every record written for it
 * newest first. Nothing is inferred: a day with no row shows as no record.
 */
export default function PrayerDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ key: string }>();
  const prayer = PRAYER_KEYS.includes(params.key as PrayerKey) ? (params.key as PrayerKey) : 'fajr';
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const recordsVersion = useStore((s) => s.prayers);
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const [rows, setRows] = useState<PrayerRecord[] | null>(null);
  const [visible, setVisible] = useState(PAGE);
  const todayKey = dayKey(new Date());
  const period = useMemo(() => resolvePeriod(preset, todayKey), [preset, todayKey]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await prayersBetween(period.range.fromKey, period.range.toKey);
      if (alive) setRows(list.filter((r) => r.prayer === prayer));
    })();
    return () => {
      alive = false;
    };
  }, [period, prayer, recordsVersion]);

  const stats = useMemo(() => {
    const list = rows ?? [];
    const onTime = list.filter((r) => r.status === 'ontime').length;
    const late = list.filter((r) => r.status === 'late').length;
    const missed = list.filter((r) => r.status === 'missed').length;
    const days = period.days;
    const unrecorded = Math.max(0, days - onTime - late - missed);
    const scheduled = days;
    return { onTime, late, missed, unrecorded, scheduled, completed: onTime + late };
  }, [rows, period.days]);

  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1)), [rows]);

  return (
    <Screen>
      <PageHeader
        title={t(`prayer.${prayer}`)}
        subtitle={`${t(period.labelKey)} · ${rangeLabel(period.range.fromKey, period.range.toKey, lang)}`}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PeriodBar value={preset} onChange={setPreset} />
        {rows === null ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.head}>
                <T variant="title">{t('analytics.prayer.consistency')}</T>
                <T variant="h2" weight="semibold">
                  {percentLabel(stats.scheduled ? Math.round((stats.completed / stats.scheduled) * 100) : 0, lang)}
                </T>
              </View>
              <Meter percent={stats.scheduled ? Math.round((stats.completed / stats.scheduled) * 100) : 0} color={colors.primary} height={8} />
              <View style={styles.statsRow}>
                <Stat label={t('analytics.completed')} value={`${stats.completed} / ${stats.scheduled}`} />
                <Stat label={t('analytics.prayer.onTime')} value={String(stats.onTime)} />
                <Stat label={t('analytics.prayer.late')} value={String(stats.late)} />
              </View>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.missed')} value={String(stats.missed)} danger={stats.missed > 0} />
                <Stat label={t('analytics.unrecorded')} value={String(stats.unrecorded)} />
              </View>
              <View style={styles.stackWrap}>
                <StackedBar
                  segments={[
                    { key: 'ontime', label: t('analytics.prayer.onTime'), value: stats.onTime, color: colors.primary },
                    { key: 'late', label: t('analytics.prayer.late'), value: stats.late, color: colors.sage },
                    { key: 'missed', label: t('analytics.prayer.missed'), value: stats.missed, color: colors.error },
                    { key: 'unrecorded', label: t('analytics.unrecorded'), value: stats.unrecorded, color: colors.track },
                  ]}
                />
              </View>
            </Card>

            <SectionHeader title={t('analytics.prayer.history')} />
            <Card>
              {sorted.length === 0 ? (
                <EmptyState icon="chart" title={t('analytics.prayer.noRecords')} body={t('analytics.prayer.noRecordsBody')} />
              ) : (
                <>
                  {sorted.slice(0, visible).map((record) => (
                    <Pressable
                      key={record.id}
                      onPress={() => router.push(`/records/${record.date}`)}
                      accessibilityRole="button"
                      style={styles.line}
                    >
                      <T variant="small" style={styles.grow}>
                        {dayLabel(record.date, lang)}
                      </T>
                      <T variant="small" muted>
                        {t(STATUS_KEY[record.status] ?? 'analytics.unrecorded')}
                      </T>
                      <Icon name="chevron" size={14} color={colors.textFaint} />
                    </Pressable>
                  ))}
                  {sorted.length > visible ? (
                    <Pressable onPress={() => setVisible((v) => v + PAGE)} accessibilityRole="button" style={styles.more}>
                      <T variant="small" weight="medium" color={colors.primary}>
                        {t('analytics.prayer.loadMore')}
                      </T>
                    </Pressable>
                  ) : null}
                </>
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(1.5) },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) },
  stackWrap: { marginTop: space(3) },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3), paddingVertical: space(2) },
  grow: { flex: 1 },
  more: { paddingVertical: space(3), alignItems: 'center' },
  center: { alignItems: 'center', paddingVertical: space(4) },
});
