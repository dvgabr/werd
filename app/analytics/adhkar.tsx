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
import { useAdhkarAnalytics } from '../../src/hooks/useAnalytics';
import type { PeriodPreset } from '../../src/lib/analytics';
import { percentLabel, rangeLabel } from '../../src/lib/format';

export default function AdhkarAnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisMonth');
  const a = useAdhkarAnalytics(preset);

  return (
    <Screen>
      <PageHeader
        title={t('analytics.adhkar.title')}
        subtitle={`${t(a.period.labelKey)} · ${rangeLabel(a.period.range.fromKey, a.period.range.toKey, lang)}`}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <PeriodBar value={preset} onChange={setPreset} />
        {a.loading ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.adhkar.repetitions')} value={String(a.repetitions)} />
                <Stat label={t('common.days')} value={String(a.days)} />
              </View>
              <T variant="small" muted style={styles.note}>
                {t('analytics.adhkar.note')}
              </T>
            </Card>

            <SectionHeader title={t('analytics.adhkar.byGroup')} />
            {a.groups.map((group) => (
              <Card key={group.key}>
                <View style={styles.head}>
                  <T variant="body" weight="semibold" style={styles.grow}>
                    {t(group.labelKey)}
                  </T>
                  <Ratio label={t('analytics.adhkar.completedDays')} done={group.completedDays} total={a.days} />
                </View>
                <Meter percent={group.percent} color={colors.primary} />
                <View style={styles.detailRow}>
                  <T variant="small" muted>{`${percentLabel(group.percent, lang)}`}</T>
                  <T variant="small" muted>{`${t('analytics.adhkar.items')} ${group.total}`}</T>
                  <T variant="small" muted>{`${t('analytics.adhkar.repetitions')} ${group.repetitions}`}</T>
                </View>
              </Card>
            ))}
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
  detailRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3), marginTop: space(2) },
  note: { marginTop: space(3) },
  grow: { flex: 1 },
  center: { alignItems: 'center', paddingVertical: space(4) },
});
