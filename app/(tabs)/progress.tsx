import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { CategoryBar, Meter, WeekBars } from '../../src/components/Bars';
import { LineChart } from '../../src/components/charts/LineChart';
import { Heatmap, HeatmapLegend } from '../../src/components/charts/Heatmap';
import { Segmented } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import { useRangeStats } from '../../src/hooks/useRangeStats';
import { useDetailStats } from '../../src/hooks/useDetailStats';
import { ReadingAnalyticsSection } from '../../src/features/reading/ReadingAnalyticsSection';
import { HabitAnalyticsSection } from '../../src/features/habits/HabitAnalyticsSection';
import { DetailRow } from '../../src/components/Stat';
import rawQuran from '../../src/data/quran.json';
import { currentStreak, longestStreak, prayerStats } from '../../src/lib/report';
import { addDays, dayKey, latinDigits, num, percentLabel } from '../../src/lib/format';
import type { Category } from '../../src/types';

type Period = 'day' | 'week' | 'month' | 'year';

const DAYS: Record<Period, number> = { day: 1, week: 7, month: 30, year: 365 };

export default function ProgressScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [period, setPeriod] = useState<Period>('week');
  const [catFilter, setCatFilter] = useState<Category | 'all'>('all');
  // A horizontal ScrollView starts at its left edge even when the chips are laid
  // out for Arabic. Tracking the content and viewport widths lets the offset
  // start on the right (the first chip) without guessing or mirroring the view.
  const chipsRef = useRef<ScrollViewInstance>(null);
  const [chips, setChips] = useState({ content: 0, viewport: 0 });
  useEffect(() => {
    if (!rtl) {
      chipsRef.current?.scrollTo({ x: 0, animated: false });
      return;
    }
    if (chips.content > chips.viewport && chips.viewport > 0) {
      chipsRef.current?.scrollToEnd({ animated: false });
    }
  }, [rtl, chips.content, chips.viewport]);
  const stats = useRangeStats(DAYS[period]);
  const trend = useRangeStats(84);
  const detail = useDetailStats(DAYS[period]);

  const todayKey = dayKey();
  const percent = useMemo(() => {
    const keys = Object.keys(stats.percents);
    if (!keys.length) return 0;
    return Math.round(keys.reduce((s, k) => s + stats.percents[k], 0) / keys.length);
  }, [stats.percents]);

  const optionalAvg = useMemo(() => {
    const keys = Object.keys(stats.optionalPercents);
    if (!keys.length) return 0;
    return Math.round(keys.reduce((s, k) => s + stats.optionalPercents[k], 0) / keys.length);
  }, [stats.optionalPercents]);

  const week = useMemo(() => {
    const names = lang === 'ar' ? ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const out: { label: string; percent: number; active?: boolean }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = addDays(new Date(), -i);
      out.push({ label: names[d.getDay()], percent: stats.percents[dayKey(d)] ?? 0, active: i === 0 });
    }
    return out;
  }, [stats.percents, lang]);

  const catsAll = stats.categories.filter((c) => c.target > 0).sort((a, b) => b.target - a.target);
  const cats = catFilter === 'all' ? catsAll : catsAll.filter((c) => c.category === catFilter);
  const picked = catFilter === 'all' ? null : catsAll.find((c) => c.category === catFilter) ?? null;
  const trendDays = Math.min(DAYS[period], 30);
  const lineData = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    for (let i = trendDays - 1; i >= 0; i -= 1) {
      const d = addDays(new Date(), -i);
      const key = dayKey(d);
      out.push({ label: String(d.getDate()), value: trend.percents[key] ?? 0 });
    }
    return out;
  }, [trend.percents, trendDays]);

  const heatCells = useMemo(() => {
    const out: { date: string; percent: number }[] = [];
    for (let i = 83; i >= 0; i -= 1) {
      const d = addDays(new Date(), -i);
      const key = dayKey(d);
      out.push({ date: key, percent: trend.percents[key] ?? 0 });
    }
    return out;
  }, [trend.percents]);

  const ps = prayerStats(stats.prayers);
  const best = catsAll.length ? [...catsAll].sort((a, b) => b.done / b.target - a.done / a.target)[0] : null;
  const weakest = catsAll.length ? [...catsAll].sort((a, b) => a.done / a.target - b.done / b.target)[0] : null;

  return (
    <Screen>
      <View style={[styles.header, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <T variant="h1" weight="semibold" style={{ flex: 1 }}>
          {t('progress.title')}
        </T>
        <Pressable
          onPress={() => router.push('/analytics')}
          style={[styles.calBtn, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <Icon name="chart" size={16} color={colors.primary} />
          <T variant="small" weight="medium" color={colors.primary}>
            {t('analytics.title')}
          </T>
        </Pressable>
        <Pressable onPress={() => router.push('/calendar')} style={[styles.calBtn, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Icon name="calendar" size={16} color={colors.primary} />
          <T variant="small" weight="medium" color={colors.primary}>
            {t('calendar.title')}
          </T>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Segmented
          options={[
            { key: 'day', label: t('progress.daily') },
            { key: 'week', label: t('progress.week') },
            { key: 'month', label: t('progress.month') },
            { key: 'year', label: t('progress.year') },
          ]}
          value={period}
          onChange={setPeriod}
        />

        <Card>
          <View style={[styles.hero, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <ProgressRing percent={percent} size={124} stroke={11}>
              <T variant="h2" weight="semibold">
                {percentLabel(percent, lang)}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('progress.commitment')}
              </T>
            </ProgressRing>
            <View style={{ flex: 1, gap: space(3) }}>
              <View>
                <T variant="tiny" color={colors.textFaint}>
                  {t('progress.currentStreak')}
                </T>
                <T variant="h2" weight="semibold">
                  {`${num(currentStreak(stats.percents, todayKey), lang)} ${t('common.days')}`}
                </T>
              </View>
              <View>
                <T variant="tiny" color={colors.textFaint}>
                  {t('progress.bestStreak')}
                </T>
                <T variant="h2" weight="semibold">
                  {`${num(longestStreak(stats.percents), lang)} ${t('common.days')}`}
                </T>
              </View>
              <View>
                <T variant="tiny" color={colors.textFaint}>
                  {t('progress.optional')}
                </T>
                <T variant="body" weight="semibold">
                  {percentLabel(optionalAvg, lang)}
                </T>
              </View>
            </View>
          </View>
        </Card>

        <Card>
          <T variant="small" weight="medium" color={colors.textMuted}>
            {t('progress.last7')}
          </T>
          <View style={{ marginTop: space(3) }}>
            <WeekBars data={week} />
          </View>
        </Card>

        <View>
          <SectionHeader title={t('progress.trend')} />
          <Card>
            {lineData.every((d) => d.value === 0) ? (
              <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(3) }}>
                {t('progress.trendEmpty')}
              </T>
            ) : null}
            <LineChart data={lineData} />
          </Card>
        </View>

        <View>
          <SectionHeader title={t('progress.heatmap')} />
          <Card>
            <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(3) }}>
              {t('progress.heatmapHint')}
            </T>
            <Heatmap cells={heatCells} />
            <HeatmapLegend />
          </Card>
        </View>

        <View>
          <SectionHeader title={t('progress.byCategory')} />
          <ScrollView
            ref={chipsRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(e) => {
              const viewport = e.nativeEvent.layout.width;
              setChips((s) => (s.viewport === viewport ? s : { ...s, viewport }));
            }}
            onContentSizeChange={(content) => {
              setChips((s) => (s.content === content ? s : { ...s, content }));
            }}
            contentContainerStyle={{
              gap: space(2),
              paddingBottom: space(3),
              flexGrow: 1,
              flexDirection: rtl ? 'row-reverse' : 'row',
            }}
          >
            {(['all', ...catsAll.map((c) => c.category)] as (Category | 'all')[]).map((key) => {
              const active = catFilter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setCatFilter(key)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'all' ? t('common.all') : t(`cat.${key}`)}
                >
                  <T variant="tiny" weight={active ? 'semibold' : 'medium'} color={active ? colors.onPrimary : colors.textMuted}>
                    {key === 'all' ? t('common.all') : t(`cat.${key}`)}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>
          {picked ? (
            <Card style={{ marginBottom: space(3), gap: space(2) }}>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'baseline', gap: space(2) }}>
                <T variant="h2" weight="semibold">
                  {percentLabel(Math.round((picked.done / picked.target) * 100), lang)}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                  {`${picked.done} ${t('common.of')} ${picked.target} · ${t(`cat.${picked.category}`)}`}
                </T>
              </View>
              <Meter percent={Math.round((picked.done / picked.target) * 100)} height={5} />
            </Card>
          ) : null}
          <Card style={{ gap: space(3.5) }}>
            {cats.length ? (
              cats.map((c) => (
                <CategoryBar
                  key={c.category}
                  label={t(`cat.${c.category}`)}
                  percent={Math.round((c.done / c.target) * 100)}
                  right={percentLabel(Math.round((c.done / c.target) * 100), lang)}
                />
              ))
            ) : (
              <T variant="small" color={colors.textFaint}>
                {catFilter === 'all' ? t('progress.noData') : t('progress.noCategoryData')}
              </T>
            )}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('detail.title')} />
          <View style={{ gap: space(3) }}>
            <Card style={{ gap: space(2) }}>
              <T variant="small" weight="medium" color={colors.textMuted}>
                {t('detail.quran')}
              </T>
              <DetailRow label={t('detail.pages')} value={latinDigits(num(detail.quranPages, lang))} />
              <DetailRow label={t('detail.sessions')} value={String(detail.quranSessions)} />
              <DetailRow label={t('detail.daysRead')} value={String(detail.quranDays)} />
              {detail.lastQuran ? (
                <DetailRow
                  label={t('detail.lastRead')}
                  value={`${surahName(detail.lastQuran.surah, lang)} · ${detail.lastQuran.ayahEnd}`}
                />
              ) : null}
            </Card>
            <Card style={{ gap: space(2) }}>
              <T variant="small" weight="medium" color={colors.textMuted}>
                {t('detail.adhkar')}
              </T>
              <DetailRow label={t('detail.dhikrCount')} value={String(detail.dhikrCount)} />
              <DetailRow label={t('detail.dhikrDone')} value={String(detail.dhikrCompleted)} />
              <DetailRow label={t('detail.dhikrDays')} value={String(detail.dhikrDays)} />
            </Card>
            <Card style={{ gap: space(2) }}>
              <T variant="small" weight="medium" color={colors.textMuted}>
                {t('detail.fasting')}
              </T>
              <DetailRow label={t('detail.fasted')} value={String(detail.fastingCompleted)} />
              <DetailRow label={t('detail.planned')} value={String(detail.fastingPlanned)} />
            </Card>
          </View>
        </View>

        <ReadingAnalyticsSection />

        <HabitAnalyticsSection />

        <View>
          <SectionHeader title={t('progress.prayers')} />
          <Card>
            <View style={[styles.prayerHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('progress.onTime')}
                </T>
                <T variant="h2" weight="semibold">
                  {percentLabel(ps.onTimePercent, lang)}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('prayer.late')}
                </T>
                <T variant="h2" weight="semibold" color={colors.warning}>
                  {num(ps.late, lang)}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('prayer.missed')}
                </T>
                <T variant="h2" weight="semibold" color={colors.error}>
                  {num(ps.missed, lang)}
                </T>
              </View>
            </View>
            <View style={{ marginTop: space(3) }}>
              <Meter percent={ps.onTimePercent} />
            </View>
          </Card>
        </View>

        {best && weakest && best.category !== weakest.category ? (
          <View>
            <SectionHeader title={t('progress.best')} />
            <Card style={{ gap: space(3) }}>
              <View style={[styles.bwRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.bwDot, { backgroundColor: colors.primary }]} />
                <T variant="small" style={{ flex: 1 }}>
                  {`${t('detail.bestLabel')} · ${t(`cat.${best.category}`)}`}
                </T>
                <T variant="small" color={colors.textMuted}>
                  {percentLabel(Math.round((best.done / best.target) * 100), lang)}
                </T>
              </View>
              <View style={[styles.bwRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.bwDot, { backgroundColor: colors.warning }]} />
                <T variant="small" style={{ flex: 1 }}>
                  {`${t('detail.weakestLabel')} · ${t(`cat.${weakest.category}`)}`}
                </T>
                <T variant="small" color={colors.textMuted}>
                  {percentLabel(Math.round((weakest.done / weakest.target) * 100), lang)}
                </T>
              </View>
            </Card>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2),
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calBtn: { alignItems: 'center', gap: 6, paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  header: { paddingHorizontal: space(5), paddingBottom: space(4) },
  hero: { alignItems: 'center', gap: space(5) },
  prayerHead: { alignItems: 'flex-end', gap: space(3) },
  bwRow: { alignItems: 'center', gap: space(2.5) },
  bwDot: { width: 8, height: 8, borderRadius: 4 },
});

const SURAHS = (rawQuran as { surahs: { n: number; name: string; en: string }[] }).surahs;

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function surahName(n: number, lang: 'ar' | 'en'): string {
  const s = SURAHS.find((x) => x.n === n);
  if (!s) return String(n);
  return lang === 'ar' ? `سورة ${s.name.replace(TASHKEEL, '')}` : s.en;
}

