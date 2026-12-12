import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Stat } from '../../src/components/Stat';
import { space } from '../../src/theme';
import { PeriodBar } from '../../src/features/analytics/PeriodBar';
import { LineChart } from '../../src/components/charts/LineChart';
import { useQuranAnalytics } from '../../src/hooks/useAnalytics';
import type { PeriodPreset } from '../../src/lib/analytics';
import { rangeLabel } from '../../src/lib/format';

export default function QuranAnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const q = useQuranAnalytics(preset);

  return (
    <Screen>
      <PageHeader
        title={t('analytics.quran.title')}
        subtitle={`${t(q.period.labelKey)} · ${rangeLabel(q.period.range.fromKey, q.period.range.toKey, lang)}`}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PeriodBar value={preset} onChange={setPreset} />
        {q.loading ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : (
          <>
            <SectionHeader title={t('analytics.quran.reading')} />
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.pages')} value={String(q.pages)} />
                <Stat label={t('analytics.quran.ayat')} value={String(q.ayat)} />
                <Stat label={t('analytics.quran.minutes')} value={String(q.minutes)} />
              </View>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.sessions')} value={String(q.sessions)} />
                <Stat label={t('analytics.quran.daysRead')} value={String(q.daysRead)} />
                <Stat label={t('analytics.quran.averageDaily')} value={String(q.averageDailyPages)} />
              </View>
              <T variant="small" muted style={styles.note}>
                {t('analytics.quran.readingNote')}
              </T>
            </Card>

            <Card>
              <View style={styles.chartHead}>
                <T variant="title">{t('analytics.quran.minutesTrend')}</T>
                <T variant="small" muted>
                  {t('analytics.quran.minutesTrendHint')}
                </T>
              </View>
              <LineChart
                data={q.minutesByDay.slice(-30).map((d) => ({ label: d.label, value: d.value }))}
                height={120}
                max={Math.max(30, ...q.minutesByDay.map((d) => d.value))}
              />
            </Card>

            <SectionHeader title={t('analytics.quran.memorization')} />
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.memorizedAyat')} value={String(q.memorizedAyat)} />
                <Stat label={t('analytics.quran.ranges')} value={String(q.memorizationRanges)} />
              </View>
              <T variant="small" muted style={styles.note}>
                {t('analytics.quran.memorizationNote')}
              </T>
            </Card>

            <SectionHeader title={t('analytics.quran.revision')} />
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.revisionsCompleted')} value={String(q.revisionsCompleted)} />
                <Stat label={t('analytics.quran.revisionsDue')} value={String(q.revisionsDue)} />
                <Stat label={t('analytics.quran.revisionsOverdue')} value={String(q.revisionsOverdue)} danger={q.revisionsOverdue > 0} />
              </View>
              <T variant="small" muted style={styles.note}>
                {t('analytics.quran.revisionNote')}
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
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) },
  note: { marginTop: space(3) },
  center: { alignItems: 'center', paddingVertical: space(4) },
  chartHead: { gap: 2, marginBottom: space(2) },
});
