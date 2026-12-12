import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { Pill } from '../../src/components/controls';
import { space } from '../../src/theme';
import { useHeatmap } from '../../src/hooks/useAnalytics';
import { HEAT_STATES, type HeatCategory, type DayState } from '../../src/lib/analytics';
import { dayLabel } from '../../src/lib/format';

const FILTERS: HeatCategory[] = ['all', 'prayer', 'adhkar', 'quran', 'habits', 'fasting'];

const STATE_LABEL: Record<DayState, string> = {
  completed: 'analytics.dayState.completed',
  partial: 'analytics.dayState.partial',
  missed: 'analytics.dayState.missed',
  unrecorded: 'analytics.dayState.unrecorded',
  notScheduled: 'analytics.dayState.notScheduled',
};

export default function HeatmapScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [category, setCategory] = useState<HeatCategory>('all');
  const { cells, loading } = useHeatmap(category, 182);

  const stateColor = useMemo(
    () => ({
      completed: colors.primary,
      partial: colors.sage,
      missed: colors.error,
      unrecorded: colors.track,
      notScheduled: colors.surfaceAlt,
    }) as Record<DayState, string>,
    [colors],
  );

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const cell of cells) out[cell.state] = (out[cell.state] ?? 0) + 1;
    return out;
  }, [cells]);

  return (
    <Screen>
      <PageHeader title={t('analytics.heatmap.title')} subtitle={t('analytics.heatmap.subtitle')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.filters}>
          {FILTERS.map((key) => (
            <Pill key={key} label={t(`analytics.heatmap.${key}`)} active={category === key} onPress={() => setCategory(key)} />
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
              <View style={styles.grid}>
                {cells.map((cell) => (
                  <Pressable
                    key={cell.key}
                    onPress={() => router.push(`/records/${cell.key}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayLabel(cell.key, lang)} · ${t(STATE_LABEL[cell.state])}`}
                    style={[styles.cell, { backgroundColor: stateColor[cell.state], opacity: cell.future ? 0.35 : 1 }]}
                  />
                ))}
              </View>
            </Card>

            <Card>
              {HEAT_STATES.map((state) => (
                <View key={state} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: stateColor[state] }]} />
                  <T variant="small" style={styles.grow}>
                    {t(STATE_LABEL[state])}
                  </T>
                  <T variant="small" muted style={styles.numeric}>
                    {String(counts[state] ?? 0)}
                  </T>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  cell: { width: 12, height: 12, borderRadius: 3 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 4 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  grow: { flex: 1 },
  numeric: { writingDirection: 'ltr' },
  center: { alignItems: 'center', paddingVertical: space(4) },
});
