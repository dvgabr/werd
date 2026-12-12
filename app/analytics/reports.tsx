import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, EmptyState, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Segmented } from '../../src/components/controls';
import { Meter } from '../../src/components/Bars';
import { Stat } from '../../src/components/Stat';
import { Ratio } from '../../src/components/Ratio';
import { radius, space } from '../../src/theme';
import { Button } from '../../src/components/controls';
import { reportCsv, reportHtml } from '../../src/lib/analytics';
import { exportReportPdf } from '../../src/lib/analytics/pdf';
import { saveTextFile } from '../../src/lib/download';
import { useReport } from '../../src/hooks/useAnalytics';
import { directionLabelKey, type ReportScope } from '../../src/lib/analytics';
import { dayLabel, percentLabel, rangeLabel } from '../../src/lib/format';

const SCOPES: ReportScope[] = ['daily', 'weekly', 'monthly', 'yearly'];

const DAY_STATE_KEY: Record<string, string> = {
  completed: 'analytics.dayState.completed',
  partial: 'analytics.dayState.partial',
  missed: 'analytics.dayState.missed',
  unrecorded: 'analytics.dayState.unrecorded',
  notScheduled: 'analytics.dayState.notScheduled',
};

export default function ReportsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const [scope, setScope] = useState<ReportScope>('weekly');
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const { report, loading, period } = useReport(scope);

  return (
    <Screen>
      <PageHeader
        title={t('analytics.reports.title')}
        subtitle={`${t(period.labelKey)} · ${rangeLabel(period.range.fromKey, period.range.toKey, lang)}`}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Segmented options={SCOPES.map((s) => ({ key: s, label: t(`analytics.reports.scope.${s}`) }))} value={scope} onChange={setScope} />
        {loading || !report ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : (
          <>
            {report.analytics.groups
              .filter((group) => group.current.scheduled > 0 || group.current.completed > 0)
              .map((group) => (
              <Card key={group.key}>
                <View style={styles.head}>
                  <T variant="title">{t(`analytics.group.${group.key}`)}</T>
                  <T variant="h2" weight="semibold">
                    {percentLabel(group.current.percent, lang)}
                  </T>
                </View>
                <Meter percent={group.current.percent} color={group.key === 'required' ? colors.primary : colors.sage} height={8} />
                <View style={styles.statsRow}>
                  <Stat label={t('analytics.completed')} value={`${group.current.completed} / ${group.current.scheduled}`} />
                  <Stat label={t('analytics.missed')} value={String(group.current.missed)} danger={group.current.missed > 0} />
                  <Stat label={t('analytics.unrecorded')} value={String(group.current.unrecorded)} />
                </View>
                {group.comparison && group.comparison.baseline === 'ok' ? (
                  <T variant="small" muted style={styles.note}>
                    {`${t('analytics.vsPrevious')}: ${t(directionLabelKey(group.comparison.direction))} ${group.comparison.delta > 0 ? '+' : ''}${group.comparison.delta}`}
                  </T>
                ) : null}
              </Card>
            ))}

            <Card>
              <T variant="small" muted>
                {t('analytics.reports.exportNote')}
              </T>
              <View style={styles.exportRow}>
                <Button
                  label={t('analytics.reports.exportCsv')}
                  onPress={() => saveTextFile(`ward-report-${period.range.fromKey}_${period.range.toKey}.csv`, reportCsv(report, lang), 'text/csv;charset=utf-8')}
                />
                <Button
                  label={t('analytics.reports.exportHtml')}
                  variant="ghost"
                  onPress={() => saveTextFile(`ward-report-${period.range.fromKey}_${period.range.toKey}.html`, reportHtml(report, lang), 'text/html;charset=utf-8')}
                />
              </View>
              <View style={styles.exportRow}>
                <Button
                  label={t('analytics.reports.exportPdf')}
                  onPress={async () => {
                    setPdfNote(t('analytics.reports.pdfOpening'));
                    const result = await exportReportPdf(report, lang);
                    setPdfNote(result.ok ? t('analytics.reports.pdfStarted') : `${t('analytics.reports.pdfFailed')}: ${result.message}`);
                  }}
                />
              </View>
              {pdfNote ? (
                <T variant="small" muted style={styles.note}>
                  {pdfNote}
                </T>
              ) : null}
              <T variant="tiny" color={colors.textFaint} style={styles.note}>
                {t('analytics.reports.pdfNote')}
              </T>
            </Card>

            <SectionHeader title={t('analytics.reports.prayers')} />
            <Card>
              {report.prayers.map((row) => (
                <View key={row.prayer} style={styles.line}>
                  <T variant="small" style={styles.grow}>
                    {t(`prayer.${row.prayer}`)}
                  </T>
                  <Ratio label={t('analytics.completed')} done={row.completed} total={row.scheduled} />
                </View>
              ))}
            </Card>

            <SectionHeader title={t('analytics.quran.title')} />
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.pages')} value={String(report.quran.pages)} />
                <Stat label={t('analytics.quran.ayat')} value={String(report.quran.ayat)} />
                <Stat label={t('analytics.quran.daysRead')} value={String(report.quran.daysRead)} />
              </View>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.quran.memorizedAyat')} value={String(report.memorization.memorizedAyat)} />
                <Stat label={t('analytics.quran.revisionsDue')} value={String(report.revisions.due)} />
                <Stat label={t('analytics.quran.revisionsOverdue')} value={String(report.revisions.overdue)} danger={report.revisions.overdue > 0} />
              </View>
            </Card>

            <SectionHeader title={t('analytics.fasting.title')} />
            <Card>
              <View style={styles.statsRow}>
                <Stat label={t('analytics.fasting.completed')} value={String(report.fasting.completed)} />
                <Stat label={t('analytics.fasting.planned')} value={String(report.fasting.planned)} />
                <Stat label={t('analytics.fasting.cancelled')} value={String(report.fasting.cancelled)} />
              </View>
            </Card>

            {report.habits.length > 0 ? (
              <>
                <SectionHeader title={t('analytics.habits.title')} />
                <Card>
                  {report.habits
                    .filter((h) => h.scheduled > 0)
                    .slice(0, 8)
                    .map((h) => (
                      <View key={h.activity.id} style={styles.line}>
                        <T variant="small" style={styles.grow}>
                          {lang === 'ar' ? h.activity.titleAr : h.activity.titleEn}
                        </T>
                        <Ratio label={t('analytics.completed')} done={h.completed} total={h.scheduled} />
                      </View>
                    ))}
                </Card>
              </>
            ) : null}

            {scope === 'weekly' || scope === 'monthly' ? (
              <>
                <SectionHeader title={t('analytics.reports.dailyBreakdown')} />
                <Card>
                  {report.days.length === 0 ? (
                    <EmptyState icon="chart" title={t('analytics.empty')} body={t('analytics.emptyBody')} />
                  ) : (
                    report.days.map((day) => (
                      <View key={day.key} style={styles.line}>
                        <T variant="small">{dayLabel(day.key, lang)}</T>
                        <T variant="tiny" muted>
                          {t(DAY_STATE_KEY[day.state])}
                        </T>
                        <Ratio label={t('analytics.completed')} done={day.required.completed} total={day.required.scheduled} />
                      </View>
                    ))
                  )}
                </Card>
                {report.bestDay && report.weakestDay ? (
                  <Card>
                    <T variant="small" muted>
                      {`${t('analytics.reports.bestDay')}: ${dayLabel(report.bestDay.key, lang)} · ${t('analytics.reports.weakestDay')}: ${dayLabel(report.weakestDay.key, lang)}`}
                    </T>
                  </Card>
                ) : null}
              </>
            ) : null}

            {scope === 'yearly' ? (
              <>
                <SectionHeader title={t('analytics.reports.monthlyPerformance')} />
                <Card>
                  {report.months.map((month) => (
                    <View key={month.monthKey} style={styles.monthRow}>
                      <T variant="small" style={styles.grow}>
                        {month.monthKey}
                      </T>
                      <View style={styles.monthBar}>
                        <Meter percent={month.required.percent} color={colors.primary} />
                      </View>
                      <T variant="small" muted style={styles.numeric}>
                        {percentLabel(month.required.percent, lang)}
                      </T>
                    </View>
                  ))}
                </Card>
              </>
            ) : null}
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
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2), paddingVertical: space(1.5) },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: space(1.5) },
  monthBar: { flex: 1 },
  grow: { flex: 1 },
  numeric: { writingDirection: 'ltr' },
  note: { marginTop: space(3) },
  center: { alignItems: 'center', paddingVertical: space(4) },
  exportRow: { flexDirection: 'row', gap: space(2), marginTop: space(3) },
});
