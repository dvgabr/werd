import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, EmptyState, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Pill, Segmented } from '../../src/components/controls';
import { Meter } from '../../src/components/Bars';
import { Stat } from '../../src/components/Stat';
import { Ratio } from '../../src/components/Ratio';
import { space } from '../../src/theme';
import { useHabitAnalytics } from '../../src/hooks/useAnalytics';
import type { PeriodPreset } from '../../src/lib/analytics';
import { percentLabel, rangeLabel } from '../../src/lib/format';

const MAIN: PeriodPreset[] = ['today', 'thisWeek', 'thisMonth', 'thisYear'];
const EXTRA: PeriodPreset[] = ['yesterday', 'lastWeek', 'lastMonth', 'last3Months', 'last6Months'];

export default function HabitAnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const { rows, period, loading } = useHabitAnalytics(preset);

  const scheduled = rows.reduce((sum, r) => sum + r.scheduled, 0);
  const completed = rows.reduce((sum, r) => sum + r.completed, 0);
  const percent = scheduled ? Math.round((completed / scheduled) * 100) : 0;
  const sorted = [...rows].filter((r) => r.scheduled > 0).sort((a, b) => b.percent - a.percent);

  return (
    <Screen>
      <PageHeader
        title={t('analytics.habits.title')}
        subtitle={`${t(period.labelKey)} · ${rangeLabel(period.range.fromKey, period.range.toKey, lang)}`}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Segmented options={MAIN.map((p) => ({ key: p, label: t(`analytics.period.${p}`) }))} value={preset} onChange={setPreset} />
        <View style={styles.chips}>
          {EXTRA.map((p) => (
            <Pill key={p} label={t(`analytics.period.${p}`)} active={preset === p} onPress={() => setPreset(p)} />
          ))}
        </View>

        {loading ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : sorted.length === 0 ? (
          <Card>
            <EmptyState icon="chart" title={t('analytics.empty')} body={t('analytics.emptyBody')} />
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.head}>
                <T variant="title">{t('analytics.habits.overall')}</T>
                <T variant="h2" weight="semibold">
                  {percentLabel(percent, lang)}
                </T>
              </View>
              <Meter percent={percent} color={colors.primary} height={8} />
              <View style={styles.statsRow}>
                <Stat label={t('analytics.completed')} value={`${completed} / ${scheduled}`} />
                <Stat label={t('analytics.habits.count')} value={String(sorted.length)} />
              </View>
            </Card>

            <SectionHeader title={t('analytics.habits.byHabit')} />
            {sorted.map((row) => (
              <Card key={row.activity.id}>
                <View style={styles.head}>
                  <T variant="body" weight="semibold" style={styles.grow}>
                    {lang === 'ar' ? row.activity.titleAr : row.activity.titleEn}
                  </T>
                  <Ratio label={t('analytics.completed')} done={row.completed} total={row.scheduled} />
                </View>
                <Meter percent={row.percent} color={colors.primary} />
                <View style={styles.detailRow}>
                  <T variant="small" muted>{`${t('analytics.habits.currentStreak')} ${row.streak.current}`}</T>
                  <T variant="small" muted>{`${t('analytics.habits.longestStreak')} ${row.streak.longest}`}</T>
                  <T variant="small" muted>{`${t('analytics.missed')} ${row.missing}`}</T>
                  <T variant="small" muted>{`${t('analytics.unrecorded')} ${row.incomplete}`}</T>
                </View>
              </Card>
            ))}
            <Card>
              <T variant="small" muted>
                {t('analytics.habits.note')}
              </T>
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), paddingVertical: space(1.5) },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(1.5) },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) },
  detailRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3), marginTop: space(2) },
  center: { alignItems: 'center', paddingVertical: space(4) },
  grow: { flex: 1 },
});
