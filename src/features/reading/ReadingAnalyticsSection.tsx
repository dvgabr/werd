import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Card, SectionHeader } from '../../components/layout';
import { CategoryBar, Meter } from '../../components/Bars';
import { LineChart } from '../../components/charts/LineChart';
import { Segmented } from '../../components/controls';
import { space } from '../../theme';
import { useReadingAnalytics } from '../../hooks/useReadingAnalytics';
import { Stat } from '../../components/Stat';
import { latinDigits, num, percentLabel } from '../../lib/format';

type Tab = 'quran' | 'hifz' | 'hadith' | 'tafsir';

/**
 * Reading analytics for the four Stage 3 modules (Quran, memorization, hadith,
 * tafsir). Every number is read from saved records; when a module has no rows
 * yet the section says so instead of showing a placeholder percentage.
 */
export function ReadingAnalyticsSection() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [tab, setTab] = useState<Tab>('quran');
  const a = useReadingAnalytics();

  const dir = { flexDirection: rtl ? ('row-reverse' as const) : ('row' as const) };

  return (
    <View>
      <SectionHeader title={t('read.title')} />
      <View style={{ marginBottom: space(3) }}>
        <Segmented
          options={[
            { key: 'quran', label: t('read.quran') },
            { key: 'hifz', label: t('read.hifz') },
            { key: 'hadith', label: t('read.hadith') },
            { key: 'tafsir', label: t('read.tafsir') },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {tab === 'quran' ? (
        <Card style={{ gap: space(3) }}>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.pagesToday')} value={num(a.quran.pagesToday, lang)} />
            <Stat label={t('read.pagesWeek')} value={num(a.quran.pagesWeek, lang)} />
            <Stat label={t('read.pagesMonth')} value={num(a.quran.pagesMonth, lang)} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.pagesTotal')} value={num(a.quran.pagesTotal, lang)} />
            <Stat label={t('read.ayatTotal')} value={num(a.quran.ayatTotal, lang)} />
            <Stat label={t('read.streak')} value={num(a.quran.streak, lang)} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.juz')} value={`${num(a.quran.juzCompleted, lang)} / 30`} />
            <Stat
              label={t('read.lastPosition')}
              value={a.quran.lastPosition ? `${a.quran.lastPosition.surah}:${latinDigits(String(a.quran.lastPosition.ayah))}` : '—'}
            />
            <Stat label={t('read.consistency')} value={percentLabel(a.quran.consistency, lang)} />
          </View>
          <Meter percent={a.quran.consistency} height={5} />
          <T variant="tiny" color={colors.textFaint}>
            {t('read.last30')}
          </T>
          <LineChart
            data={a.quran.pagesByDay.map((d) => ({ label: String(Number(d.date.slice(8, 10))), value: d.value }))}
          />
          {a.quran.pagesTotal === 0 ? (
            <T variant="small" color={colors.textFaint}>
              {t('read.noRecords')}
            </T>
          ) : null}
        </Card>
      ) : null}

      {tab === 'hifz' ? (
        <Card style={{ gap: space(3) }}>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.memorizedAyat')} value={num(a.memorization.memorizedAyahs, lang)} />
            <Stat label={t('read.memorizedPages')} value={num(a.memorization.memorizedPages, lang)} />
            <Stat label={t('read.completeSurahs')} value={num(a.memorization.completeSurahs, lang)} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.newWeek')} value={num(a.memorization.newThisWeek, lang)} />
            <Stat label={t('read.reviewsCompleted')} value={num(a.memorization.reviewsCompleted, lang)} />
            <Stat label={t('read.reviewsDue')} value={num(a.memorization.reviewsDue, lang)} danger={a.memorization.overdue > 0} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.overdue')} value={num(a.memorization.overdue, lang)} danger={a.memorization.overdue > 0} />
            <Stat label={t('read.reviewsPerWeek')} value={num(a.memorization.reviewsPerWeek, lang)} />
            <Stat
              label={t('read.avgQuality')}
              value={a.memorization.averageQuality === null ? '—' : `${latinDigits(String(a.memorization.averageQuality))} / 5`}
            />
          </View>
          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {`${t('read.completionRate')}: ${percentLabel(a.memorization.completionRate, lang)}`}
            </T>
            <Meter percent={a.memorization.completionRate} height={5} />
          </View>
          {a.memorization.quality.length ? (
            <View style={{ gap: space(2.5) }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('read.quality')}
              </T>
              {a.memorization.quality.map((q) => {
                const max = Math.max(...a.memorization.quality.map((x) => x.count));
                return (
                  <CategoryBar
                    key={q.quality}
                    label={`${q.quality} / 5`}
                    percent={Math.round((q.count / max) * 100)}
                    right={num(q.count, lang)}
                  />
                );
              })}
            </View>
          ) : null}
          {a.memorization.memorizedAyahs === 0 && a.memorization.reviewsCompleted === 0 ? (
            <T variant="small" color={colors.textFaint}>
              {t('read.noRecords')}
            </T>
          ) : null}
        </Card>
      ) : null}

      {tab === 'hadith' ? (
        <Card style={{ gap: space(3) }}>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.totalRead')} value={num(a.hadith.total, lang)} />
            <Stat label={t('common.today')} value={num(a.hadith.today, lang)} />
            <Stat label={t('read.pagesWeek')} value={num(a.hadith.week, lang)} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.pagesMonth')} value={num(a.hadith.month, lang)} />
            <Stat label={t('read.dailyAverage')} value={num(a.hadith.dailyAverage, lang)} />
            <Stat label={t('read.streak')} value={num(a.hadith.streak, lang)} />
          </View>
          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {`${t('read.consistency')}: ${percentLabel(a.hadith.consistency, lang)} · ${t('read.activeDays')} ${num(a.hadith.activeDays, lang)}`}
            </T>
            <Meter percent={a.hadith.consistency} height={5} />
          </View>
          {a.hadith.collections.length ? (
            <View style={{ gap: space(2.5) }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('read.collections')}
              </T>
              {a.hadith.collections.map((c) => (
                <CategoryBar
                  key={c.id}
                  label={c.nameAr}
                  percent={c.percent}
                  right={`${num(c.read, lang)} / ${num(c.total, lang)}`}
                />
              ))}
            </View>
          ) : null}
          {a.hadith.total === 0 ? (
            <T variant="small" color={colors.textFaint}>
              {t('read.noRecords')}
            </T>
          ) : null}
        </Card>
      ) : null}

      {tab === 'tafsir' ? (
        <Card style={{ gap: space(3) }}>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.ayatExplained')} value={num(a.tafsir.distinct, lang)} />
            <Stat label={t('read.tafsirSessions')} value={num(a.tafsir.total, lang)} />
            <Stat label={t('common.today')} value={num(a.tafsir.today, lang)} />
          </View>
          <View style={[styles.row, dir]}>
            <Stat label={t('read.pagesWeek')} value={num(a.tafsir.week, lang)} />
            <Stat label={t('read.pagesMonth')} value={num(a.tafsir.month, lang)} />
            <Stat label={t('read.activeDays')} value={num(a.tafsir.activeDays, lang)} />
          </View>
          <View style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {`${t('read.completion')}: ${percentLabel(a.tafsir.completion, lang)}`}
            </T>
            <Meter percent={a.tafsir.completion} height={5} />
          </View>
          {a.tafsir.total === 0 ? (
            <T variant="small" color={colors.textFaint}>
              {t('read.noRecords')}
            </T>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  row: { alignItems: 'flex-end', gap: space(3) },
});
