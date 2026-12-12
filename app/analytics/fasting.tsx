import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Meter } from '../../src/components/Bars';
import { Stat } from '../../src/components/Stat';
import { Ratio } from '../../src/components/Ratio';
import { space } from '../../src/theme';
import { PeriodBar } from '../../src/features/analytics/PeriodBar';
import { useFastingAnalytics } from '../../src/hooks/useAnalytics';
import { FASTING_LABELS } from '../../src/lib/fasting';
import type { PeriodPreset } from '../../src/lib/analytics';
import { percentLabel, rangeLabel } from '../../src/lib/format';

export default function FastingAnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisYear');
  const f = useFastingAnalytics(preset);
  const stats = f.stats;
  const byType = stats.byType.filter((row) => row.completed + row.planned + row.cancelled > 0);

  return (
    <Screen>
      <PageHeader
        title={t('analytics.fasting.title')}
        subtitle={`${t(f.period.labelKey)} · ${rangeLabel(f.period.range.fromKey, f.period.range.toKey, lang)}`}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PeriodBar value={preset} onChange={setPreset} />
        {f.loading ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.head}>
                <T variant="title">{t('analytics.fasting.consistency')}</T>
                <T variant="h2" weight="semibold">
                  {percentLabel(stats.consistency, lang)}
                </T>
              </View>
              <Meter percent={stats.consistency} color={colors.primary} height={8} />
              <View style={styles.statsRow}>
                <Stat label={t('analytics.fasting.completed')} value={String(stats.completed)} />
                <Stat label={t('analytics.fasting.planned')} value={String(stats.planned)} />
                <Stat label={t('analytics.fasting.cancelled')} value={String(stats.cancelled)} />
              </View>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.missed')} value={String(stats.missed)} danger={stats.missed > 0} />
              </View>
              <T variant="small" muted style={styles.note}>
                {t('analytics.fasting.note')}
              </T>
            </Card>

            <SectionHeader title={t('analytics.fasting.byType')} />
            {byType.length === 0 ? (
              <Card>
                <T variant="small" muted>
                  {t('analytics.fasting.noRecords')}
                </T>
              </Card>
            ) : (
              byType.map((row) => (
                <Card key={row.kind}>
                  <View style={styles.head}>
                    <T variant="body" weight="semibold" style={styles.grow}>
                      {lang === 'ar' ? FASTING_LABELS[row.kind].ar : FASTING_LABELS[row.kind].en}
                    </T>
                    <Ratio label={t('analytics.fasting.completed')} done={row.completed} total={row.completed + row.cancelled + row.planned} />
                  </View>
                  <Meter percent={row.completed + row.cancelled + row.planned ? Math.round((row.completed / (row.completed + row.cancelled + row.planned)) * 100) : 0} color={colors.primary} />
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(1.5) },
  note: { marginTop: space(3) },
  grow: { flex: 1 },
  center: { alignItems: 'center', paddingVertical: space(4) },
});
