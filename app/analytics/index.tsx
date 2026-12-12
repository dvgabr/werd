import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Divider, EmptyState, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Pill, Segmented } from '../../src/components/controls';
import { Meter } from '../../src/components/Bars';
import { LineChart } from '../../src/components/charts/LineChart';
import { Donut } from '../../src/components/charts/Donut';
import { StackedBar } from '../../src/components/charts/StackedBar';
import { Stat } from '../../src/components/Stat';
import { Ratio } from '../../src/components/Ratio';
import { radius, space } from '../../src/theme';
import { useAnalytics } from '../../src/hooks/useAnalytics';
import { directionLabelKey, type AnalyticsCategory, type CategoryMetrics, type Comparison, type MetricSet, type PeriodPreset } from '../../src/lib/analytics';
import { percentLabel, rangeLabel } from '../../src/lib/format';

const MAIN_PERIODS: PeriodPreset[] = ['today', 'thisWeek', 'thisMonth', 'thisYear'];
const EXTRA_PERIODS: PeriodPreset[] = ['yesterday', 'lastWeek', 'lastMonth', 'last3Months', 'last6Months'];

/** Screens that already exist for a category; anything else is not tappable. */
const CATEGORY_ROUTE: Partial<Record<AnalyticsCategory, string>> = { prayer: '/analytics/prayers', habits: '/analytics/habits', quran: '/analytics/quran', adhkar: '/analytics/adhkar', fasting: '/analytics/fasting' };

function metricLine(m: MetricSet): string {
  return `${m.completed} / ${m.scheduled}`;
}

export default function AnalyticsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [preset, setPreset] = useState<PeriodPreset>('thisWeek');
  const { result, loading, error, period } = useAnalytics(preset);

  const rangeText = rangeLabel(period.range.fromKey, period.range.toKey, lang);

  const comparisonText = (comparison: Comparison | null): string => {
    if (!comparison) return '';
    if (comparison.baseline === 'zero') return t('analytics.baselineZero');
    if (comparison.direction === 'insufficient') return t('analytics.trend.insufficient');
    const sign = comparison.delta > 0 ? '+' : '';
    const percent = comparison.percentDelta == null ? '' : ` (${sign}${comparison.percentDelta}%)`;
    return `${t(directionLabelKey(comparison.direction))} ${sign}${comparison.delta}${percent}`;
  };

  const rows = useMemo(() => result?.categories.filter((c) => c.metrics.scheduled > 0 || c.metrics.completed > 0) ?? [], [result]);

  const renderMetricCard = (title: string, current: MetricSet, previous: MetricSet | null, comparison: Comparison | null) => (
    <Card>
      <View style={styles.cardHead}>
        <T variant="title">{title}</T>
        <T variant="title" style={{ color: colors.text }}>
          {percentLabel(current.percent, 'ar')}
        </T>
      </View>
      <Meter percent={current.percent} color={colors.primary} height={8} />
      <View style={styles.stackWrap}>
        {current.completed + current.partial + current.missed > 0 ? (
        <StackedBar
          segments={[
            { key: 'completed', label: t('analytics.completed'), value: current.completed, color: colors.primary },
            { key: 'partial', label: t('analytics.partial'), value: current.partial, color: colors.sage },
            { key: 'missed', label: t('analytics.missed'), value: current.missed, color: colors.error },
            { key: 'unrecorded', label: t('analytics.unrecorded'), value: current.unrecorded, color: colors.track },
          ]}
        />
        ) : null}
      </View>
      <View style={styles.statsRow}>
        <Stat label={t('analytics.completed')} value={metricLine(current)} />
        <Stat label={t('analytics.missed')} value={String(current.missed)} danger={current.missed > 0} />
        <Stat label={t('analytics.unrecorded')} value={String(current.unrecorded)} />
      </View>
      {comparison ? (
        <View style={styles.compareRow}>
          <T variant="small" muted>
            {t('analytics.vsPrevious')}
            {previous
              ? ` · ${t('analytics.currentValue')} ${current.completed} · ${t('analytics.previousValue')} ${previous.completed}`
              : ''}
          </T>
          <T variant="small" style={{ color: comparison.direction === 'down' ? colors.error : colors.text }}>
            {comparisonText(comparison)}
          </T>
        </View>
      ) : null}
    </Card>
  );

  const renderCategory = (row: CategoryMetrics) => {
    const label = t(`analytics.category.${row.key}`);
    const route = CATEGORY_ROUTE[row.key];
    const body = (
      <View style={styles.catRow}>
        <View style={styles.catHead}>
          <T variant="body">{label}</T>
          <View style={styles.catRight}>
            {row.measure === 'count' ? (
              <T variant="body" weight="semibold">
                {t('analytics.countOnly')}
                {` ${row.metrics.completed}`}
              </T>
            ) : (
              <>
                <T variant="small" muted>
                  {percentLabel(row.metrics.percent, 'ar')}
                </T>
                <Ratio label={t('analytics.completed')} done={row.metrics.completed} total={row.metrics.scheduled} />
              </>
            )}
            {route ? <Icon name="chevron" size={16} color={colors.textMuted} /> : null}
          </View>
        </View>
        {row.measure === 'completion' ? <Meter percent={row.metrics.percent} color={colors.primary} /> : null}
        {row.metrics.unrecorded > 0 || row.metrics.missed > 0 ? (
          <T variant="small" muted>
            {`${t('analytics.missed')} ${row.metrics.missed} · ${t('analytics.unrecorded')} ${row.metrics.unrecorded}`}
          </T>
        ) : null}
      </View>
    );
    if (!route) return body;
    return (
      <Pressable onPress={() => router.push(route as never)} accessibilityRole="button">
        {body}
      </Pressable>
    );
  };

  return (
    <Screen>
      <PageHeader title={t('analytics.title')} subtitle={`${t(period.labelKey)} · ${rangeText}`} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Segmented
          options={MAIN_PERIODS.map((p) => ({ key: p, label: t(`analytics.period.${p}`) }))}
          value={preset}
          onChange={(v) => setPreset(v)}
        />
        <View style={styles.chips}>
          {EXTRA_PERIODS.map((p) => (
            <Pill key={p} label={t(`analytics.period.${p}`)} active={preset === p} onPress={() => setPreset(p)} />
          ))}
        </View>

        {loading && !result ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
              <T variant="small" muted>
                {t('analytics.loading')}
              </T>
            </View>
          </Card>
        ) : null}

        {error ? (
          <Card>
            <T variant="body">{t('analytics.error')}</T>
            <T variant="small" muted>
              {error}
            </T>
          </Card>
        ) : null}

        {result ? (
          <>
            {result.groups.map((group) =>
              group.current.scheduled > 0 || group.current.completed > 0 ? (
                <React.Fragment key={group.key}>
                  {renderMetricCard(t(`analytics.group.${group.key}`), group.current, group.previous, group.comparison)}
                </React.Fragment>
              ) : null,
            )}

            <Card>
              <T variant="small" muted style={{ textAlign: rtl ? 'right' : 'left' }}>
                {t('analytics.noRecordNote')}
              </T>
            </Card>

            <Card>
              <View style={styles.stackHead}>
                <T variant="title">{t('analytics.charts.days')}</T>
                <T variant="small" muted>
                  {t('analytics.charts.tapHint')}
                </T>
              </View>
              <Donut
                segments={[
                  { key: 'completed', label: t('analytics.dayState.completed'), value: result.days.filter((d) => d.state === 'completed').length, color: colors.primary },
                  { key: 'partial', label: t('analytics.dayState.partial'), value: result.days.filter((d) => d.state === 'partial').length, color: colors.sage },
                  { key: 'missed', label: t('analytics.dayState.missed'), value: result.days.filter((d) => d.state === 'missed').length, color: colors.error },
                  { key: 'unrecorded', label: t('analytics.dayState.unrecorded'), value: result.days.filter((d) => d.state === 'unrecorded').length, color: colors.track },
                ]}
                centerLabel={t('common.days')}
              />
            </Card>

            <Card>
              <View style={styles.stackHead}>
                <T variant="title">{t('analytics.trend.title')}</T>
                <T variant="small" muted>
                  {t('analytics.trend.hint')}
                </T>
              </View>
              <LineChart
                data={result.days.slice(-30).map((day) => ({ label: day.key.slice(8), value: day.required.percent }))}
                height={132}
              />
            </Card>

            <Pressable onPress={() => router.push('/analytics/heatmap')} accessibilityRole="button">
              <Card>
                <View style={styles.cardHead}>
                  <T variant="title">{t('analytics.heatmap.title')}</T>
                  <Icon name="chevron" size={16} color={colors.textMuted} />
                </View>
                <T variant="small" muted>
                  {t('analytics.heatmap.subtitle')}
                </T>
              </Card>
            </Pressable>

            <Pressable onPress={() => router.push('/analytics/insights')} accessibilityRole="button">
              <Card>
                <View style={styles.cardHead}>
                  <T variant="title">{t('analytics.insights.title')}</T>
                  <Icon name="chevron" size={16} color={colors.textMuted} />
                </View>
                <T variant="small" muted>
                  {t('analytics.insights.subtitle')}
                </T>
              </Card>
            </Pressable>

            <Pressable onPress={() => router.push('/analytics/reports')} accessibilityRole="button">
              <Card>
                <View style={styles.cardHead}>
                  <T variant="title">{t('analytics.reports.title')}</T>
                  <Icon name="chevron" size={16} color={colors.textMuted} />
                </View>
                <T variant="small" muted>
                  {t('analytics.reports.open')}
                </T>
              </Card>
            </Pressable>

            <SectionHeader title={t('analytics.categories')} />
            <Card>
              {rows.length ? (
                rows.map((row, index) => (
                  <React.Fragment key={row.key}>
                    {index > 0 ? <Divider /> : null}
                    {renderCategory(row)}
                  </React.Fragment>
                ))
              ) : (
                <EmptyState icon="chart" title={t('analytics.empty')} body={t('analytics.emptyBody')} />
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), paddingVertical: space(1.5) },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(1.5) },
  stackHead: { gap: 2, marginBottom: space(2) },
  stackWrap: { marginTop: space(2) },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(3) },
  compareRow: { marginTop: space(3), gap: 2 },
  catRow: { gap: 6, paddingVertical: space(3) },
  catHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catRight: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  center: { alignItems: 'center', gap: space(1.5), paddingVertical: space(4) },
  pill: { borderRadius: radius.pill, paddingHorizontal: space(4), paddingVertical: 6 },
});
