import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Pill, Segmented } from '../../src/components/controls';
import { Meter } from '../../src/components/Bars';
import { Stat } from '../../src/components/Stat';
import { Ratio } from '../../src/components/Ratio';
import { space } from '../../src/theme';
import { usePrayerAnalytics } from '../../src/hooks/useAnalytics';
import { compareValues, directionLabelKey, type PeriodPreset } from '../../src/lib/analytics';
import { percentLabel, rangeLabel } from '../../src/lib/format';

const MAIN: PeriodPreset[] = ['today', 'thisWeek', 'thisMonth', 'thisYear'];
const EXTRA: PeriodPreset[] = ['yesterday', 'lastWeek', 'lastMonth', 'last3Months', 'last6Months'];

const PRAYER_LABEL: Record<string, string> = {
  fajr: 'prayer.fajr',
  dhuhr: 'prayer.dhuhr',
  asr: 'prayer.asr',
  maghrib: 'prayer.maghrib',
  isha: 'prayer.isha',
};

export default function PrayerAnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const { rows, previous, period, loading } = usePrayerAnalytics(preset);

  const total = rows.reduce((sum, p) => sum + p.completed, 0);
  const scheduled = rows.reduce((sum, p) => sum + p.scheduled, 0);
  const onTime = rows.reduce((sum, p) => sum + p.onTime, 0);
  const late = rows.reduce((sum, p) => sum + p.late, 0);
  const missed = rows.reduce((sum, p) => sum + p.missed, 0);
  const unrecorded = rows.reduce((sum, p) => sum + p.unrecorded, 0);
  const comparison = previous ? compareValues(total, previous.completed) : null;
  const percent = scheduled ? Math.round((total / scheduled) * 100) : 0;

  return (
    <Screen>
      <PageHeader
        title={t('analytics.prayer.title')}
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
        ) : (
          <>
            <Card>
              <View style={styles.head}>
                <T variant="title">{t('analytics.prayer.consistency')}</T>
                <T variant="h2" weight="semibold">
                  {percentLabel(percent, lang)}
                </T>
              </View>
              <Meter percent={percent} color={colors.primary} height={8} />
              <View style={styles.statsRow}>
                <Stat label={t('analytics.completed')} value={`${total} / ${scheduled}`} />
                <Stat label={t('analytics.prayer.onTime')} value={String(onTime)} />
                <Stat label={t('analytics.prayer.late')} value={String(late)} />
              </View>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.missed')} value={String(missed)} danger={missed > 0} />
                <Stat label={t('analytics.unrecorded')} value={String(unrecorded)} />
              </View>
              {comparison ? (
                <T variant="small" muted style={styles.compare}>
                  {`${t('analytics.vsPrevious')}: ${
                    comparison.baseline === 'zero'
                      ? t('analytics.baselineZero')
                      : `${t(directionLabelKey(comparison.direction))} ${comparison.delta > 0 ? '+' : ''}${comparison.delta}`
                  }`}
                </T>
              ) : null}
            </Card>

            <SectionHeader title={t('analytics.prayer.byPrayer')} />
            {rows.map((row) => (
              <Pressable key={row.prayer} onPress={() => router.push(`/analytics/prayer/${row.prayer}`)} accessibilityRole="button">
              <Card>
                <View style={styles.head}>
                  <T variant="body" weight="semibold" style={styles.grow}>
                    {t(PRAYER_LABEL[row.prayer] ?? row.prayer)}
                  </T>
                  <Ratio label={t('analytics.completed')} done={row.completed} total={row.scheduled} />
                </View>
                <Meter percent={row.percent} color={colors.primary} />
                <View style={styles.detailRow}>
                  <T variant="small" muted>{`${t('analytics.prayer.onTime')} ${row.onTime}`}</T>
                  <T variant="small" muted>{`${t('analytics.prayer.late')} ${row.late}`}</T>
                  <T variant="small" muted>{`${t('analytics.missed')} ${row.missed}`}</T>
                  <T variant="small" muted>{`${t('analytics.unrecorded')} ${row.unrecorded}`}</T>
                </View>
              </Card>
              </Pressable>
            ))}
            <Card>
              <T variant="small" muted>
                {t('analytics.prayer.onTimeNote')}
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
  compare: { marginTop: space(3) },
  // Counts are written left to right even inside an RTL screen, so "0 / 11"
  // never flips into "11 / 0".
  grow: { flex: 1 },
});
