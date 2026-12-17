import { weekdayShort } from '../../src/lib/hijri';
import React, { useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { Button, Field, Segmented, Stepper } from '../../src/components/controls';
import { DatePickerSheet } from '../../src/components/DatePicker';
import { radius, space } from '../../src/theme';
import { dayKey, dayLabel, num } from '../../src/lib/format';
import { WeekBars } from '../../src/components/Bars';
import { PageSlider } from '../../src/components/PageSlider';
import { quranPeriod, quranProgress } from '../../src/lib/quran-progress';
import { activeWird, unitLabel } from '../../src/lib/quran-wird';
import { surahLabel } from '../../src/content';
import { TOPIC_AYAH_COUNT, TOPIC_COUNT } from '../../src/data/topics';
import {
  khatmaPortionRangeLabel,
  KHATMA_JUZ,
  KHATMA_PAGES,
  khatmaPagesPerDay,
  khatmaProgress,
  khatmaStats,
  type KhatmaDay,
} from '../../src/lib/khatma';

type Colors = ReturnType<typeof useTheme>['colors'];

// One small stat inside the khatma hero (value on top, label below).
function HeroStat({ label, value, colors }: { label: string; value: string; colors: Colors }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T variant="body" weight="semibold" color={colors.heroInk} style={{ fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}>
        {value}
      </T>
      <T variant="tiny" color={colors.heroMuted}>
        {label}
      </T>
    </View>
  );
}

export default function QuranScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const quran = useStore((s) => s.quran);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const createKhatma = useStore((s) => s.createKhatma);
  const completeKhatmaDay = useStore((s) => s.completeKhatmaDay);
  const clearKhatma = useStore((s) => s.clearKhatma);
  const unmarkKhatmaDay = useStore((s) => s.unmarkKhatmaDay);
  const setKhatmaPage = useStore((s) => s.setKhatmaPage);
  const undoKhatmaPage = useStore((s) => s.undoKhatmaPage);
  const listRef = useRef<FlatList>(null);
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState(() => dayKey(new Date()));
  const [pickingDate, setPickingDate] = useState(false);
  const [busy, setBusy] = useState(false);
  // The "page reached" slider is secondary, so it stays collapsed until asked for.
  const [showPage, setShowPage] = useState(false);
  // The plan's own options are optional, so they stay folded until asked for.
  const [showOptions, setShowOptions] = useState(false);
  // While the slider moves the card shows the draft page; the plan keeps the
  // committed one, so a drag never writes a record until the finger lifts.
  const [draftPage, setDraftPage] = useState<number | null>(null);
  const [startPageInput, setStartPageInput] = useState('');
  // A khatma can span a year, so the picked date always carries its year.
  const startLabel = `${dayLabel(startDate, lang)} ${startDate.slice(0, 4)}`;

  // Live preview of the last day of the plan being created.
  const endLabel = useMemo(() => {
    const d = new Date(`${startDate}T12:00:00`);
    d.setDate(d.getDate() + days - 1);
    const k = dayKey(d);
    return `${dayLabel(k, lang)} ${k.slice(0, 4)}`;
  }, [startDate, days, lang]);

  const today = dayKey(new Date());
  // The card follows the next unfinished khatma portion, so missed days stay in
  // front of the reader instead of jumping to the calendar's portion.
  const focus = useMemo(() => activeWird(quran, settings, today), [quran, settings, today]);

  const last = useMemo(() => [...quran].sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null, [quran]);
  const progress = useMemo(() => quranProgress(quran, 7), [quran]);
  const periodStats = useMemo(() => quranPeriod(quran, period === 'week' ? 7 : 30), [quran, period]);
  const weekPeak = Math.max(1, ...progress.week.map((d) => d.pages));
  const weekBars = progress.week.map((d, i) => ({
    label: weekdayShort(new Date(`${d.date}T12:00:00`), lang),
    percent: (d.pages / weekPeak) * 100,
    active: i === progress.week.length - 1,
  }));

  const plan = settings.khatma ?? null;
  const stats = useMemo(() => (plan ? khatmaStats(plan, today) : null), [plan, today]);
  // Progress measured from the page he has actually reached, not only the marks.
  const live = useMemo(() => (plan ? khatmaProgress(plan, today) : null), [plan, today]);
  const schedule = stats?.schedule ?? [];
  const pagesPerDay = khatmaPagesPerDay(days);
  // The slider follows the finger while it moves and the plan once it settles.
  const sliderValue = Math.max(1, draftPage ?? live?.position ?? 1);
  const focusDay = plan && focus.source === 'khatma' ? schedule.find((d) => d.day === focus.day) ?? null : null;
  const focusDone = !!plan && !!focusDay && plan.completed.includes(focusDay.day);
  const currentDay = focus.day ?? stats?.today?.day ?? (plan ? (stats?.state === 'upcoming' ? 1 : plan.days) : 1);
  const delayText = (focus.source === 'khatma' ? t('quran.behindDays') : t('quran.noReadingDays')).replace(
    '{days}',
    num(focus.delayDays, lang),
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const from = Number(startPageInput.replace(/[^0-9]/g, ''));
      await createKhatma(days, startDate, Number.isFinite(from) && from > 0 ? from : undefined);
    } catch {
      // The store reports the failed write; the form stays as it is.
    } finally {
      setBusy(false);
    }
  };

  const commitPage = async (page: number) => {
    setDraftPage(null);
    if (busy || !Number.isFinite(page)) return;
    setBusy(true);
    try {
      await setKhatmaPage(page);
    } catch {
      // The store reports the failed write.
    } finally {
      setBusy(false);
    }
  };

  const undoPage = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await undoKhatmaPage();
    } catch {
      // The store reports the failed write.
    } finally {
      setBusy(false);
    }
  };

  const unmark = async (day: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await unmarkKhatmaDay(day);
    } catch {
      // The store reports the failed write.
    } finally {
      setBusy(false);
    }
  };

  const complete = async (day: KhatmaDay) => {
    if (busy || day.date > today || plan?.completed.includes(day.day)) return;
    setBusy(true);
    try {
      await completeKhatmaDay(day);
    } catch {
      // The store reports the failed write.
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await clearKhatma();
    } catch {
      // The store reports the failed write.
    } finally {
      setBusy(false);
    }
  };

  // Clearing wipes the plan and its progress, so it always asks first.
  const confirmClear = () =>
    Alert.alert(t('khatma.clear'), t('khatma.clearConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('khatma.clear'), style: 'destructive', onPress: clear },
    ]);

  const jumpToCurrent = () => {
    if (!schedule.length) return;
    const index = Math.max(0, Math.min(schedule.length - 1, currentDay - 1));
    listRef.current?.scrollToIndex({ index, viewPosition: 0.2, animated: true });
  };

  return (
    <Screen scroll={false}>
      <FlatList
        ref={listRef}
        data={schedule}
        keyExtractor={(d) => String(d.day)}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={7}
        removeClippedSubviews
        // Rows have variable height, so fall back to an estimated offset when a jump misses.
        onScrollToIndexFailed={(info) =>
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
        }
        contentContainerStyle={{ paddingTop: space(2), paddingBottom: space(24) }}
        ListHeaderComponent={
          <>
            <PageHeader title={t('quran.title')} subtitle={t('quran.subtitle')} />
            <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
              <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
                <View style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={{ flex: 1 }}>
                    <T variant="tiny" color={colors.primary}>
                      {focus.source === 'khatma' ? t('quran.activeWird') : t('quran.todayWird')}
                    </T>
                    <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(1), writingDirection: 'ltr' }}>
                      {`${num(focus.done, lang)} / ${num(focus.target, lang)}`}
                    </T>
                    <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                      {unitLabel(focus.unit, lang)}
                    </T>
                    {focus.source === 'khatma' ? (
                      <T variant="tiny" color={colors.primary} style={{ marginTop: space(2) }}>
                        {`${t('khatma.day')} ${num(currentDay, lang)} ${t('khatma.of')} ${num(focus.days ?? plan?.days ?? 1, lang)} · ${t(
                          'khatma.pages',
                        )} ${num(focus.fromPage ?? 0, lang)}–${num(focus.toPage ?? 0, lang)}${
                          focus.juz ? ` · ${t('quran.juzLabel')} ${num(focus.juz, lang)}` : ''
                        }`}
                      </T>
                    ) : last ? (
                      <View style={{ marginTop: space(3), flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
                        <Icon name="book" size={14} color={colors.primary} />
                        <T variant="small" color={colors.primary}>
                          {`${t('quran.lastRead')} ${surahLabel(last.surah)} · ${t('quran.ayah')} ${last.ayahEnd}`}
                        </T>
                      </View>
                    ) : null}
                    {focus.delayDays > 0 ? (
                      <View
                        style={[
                          styles.delayChip,
                          { borderColor: colors.warning, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' },
                        ]}
                      >
                        <Icon name="clock" size={12} color={colors.warning} />
                        <T variant="tiny" weight="medium" color={colors.warning}>
                          {delayText}
                        </T>
                      </View>
                    ) : null}
                  </View>
                  <ProgressRing percent={focus.percent} size={92}>
                    <T variant="title" weight="semibold" color={colors.primary}>
                      {`${focus.percent}%`}
                    </T>
                  </ProgressRing>
                </View>
                <View style={{ marginTop: space(3) }}>
                  <Segmented
                    options={[
                      { key: 'pages', label: t('unit.pages') },
                      { key: 'verses', label: t('unit.verses') },
                    ]}
                    value={focus.unit}
                    onChange={(v) => updateSettings({ quranUnit: v })}
                  />
                </View>
              </Card>

              <View>
                <SectionHeader title={t('quran.progress')} action={t('quran.log')} onAction={() => router.push('/quran/log')} />
                <Card>
                  <View style={[styles.statGrid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{ fontSize: 10 }}>{t('quran.totalPages')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.pagesTotal)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{ fontSize: 10 }}>{t('quran.juz')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.juz)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{ fontSize: 10 }}>{t('quran.streak')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.streak)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{ fontSize: 10 }}>{t('quran.avg')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.avgPerDay)}</T>
                    </View>
                  </View>
                  <View style={{ marginTop: space(4) }}>
                    <WeekBars data={weekBars} />
                  </View>
                  <View style={{ marginTop: space(4) }}>
                    <Segmented
                      options={[
                        { key: 'week', label: t('quran.week') },
                        { key: 'month', label: t('quran.month') },
                      ]}
                      value={period}
                      onChange={setPeriod}
                    />
                    <View style={[styles.statGrid, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                      <View style={styles.stat}>
                        <T variant="tiny" color={colors.textFaint}>{t('quran.pagesShort')}</T>
                        <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.pages)}</T>
                      </View>
                      <View style={styles.stat}>
                        <T variant="tiny" color={colors.textFaint}>{t('quran.sessions')}</T>
                        <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.sessions)}</T>
                      </View>
                      <View style={styles.stat}>
                        <T variant="tiny" color={colors.textFaint}>{t('quran.versesShort')}</T>
                        <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.verses)}</T>
                      </View>
                      <View style={styles.stat}>
                        <T variant="tiny" color={colors.textFaint}>{t('quran.daysRead')}</T>
                        <T variant="body" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(periodStats.daysRead)}</T>
                      </View>
                    </View>
                  </View>
                  {progress.last ? (
                    <View style={[styles.positionRow, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <Icon name="book" size={15} color={colors.primary} />
                      <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                        {`${t('quran.position')}: ${surahLabel(progress.last.surah)} · ${t('quran.ayah')} ${progress.last.ayahEnd}`}
                      </T>
                    </View>
                  ) : null}
                </Card>
              </View>

              <Pressable
                onPress={() => router.push('/quran/hifz')}
                style={[styles.hifzRow, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="star" size={16} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {t('hifz.title')}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {t('hifz.subtitle')}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </Pressable>

              <Pressable
                onPress={() => router.push('/quran/topics')}
                style={[styles.hifzRow, { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="list" size={16} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {t('topics.title')}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {t('topics.subtitle')
                      .replace('{topics}', num(TOPIC_COUNT, lang))
                      .replace('{ayahs}', num(TOPIC_AYAH_COUNT, lang))}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </Pressable>

              {/* ───────────── Khatma ───────────── */}
              <View>
                <SectionHeader title={t('khatma.title')} />
                {plan && stats ? (
                  <View style={{ gap: space(3) }}>
                    {/* A. Hero: where am I overall */}
                    <View style={[styles.khHero, { backgroundColor: colors.hero }]}>
                      <View style={[styles.khHeroTop, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        <View style={{ flex: 1 }}>
                          <T variant="tiny" weight="semibold" color={colors.heroMuted}>
                            {t('khatma.progressLabel')}
                          </T>
                          <T variant="h2" weight="semibold" color={colors.heroInk} style={{ marginTop: space(1) }}>
                            {stats.complete
                              ? t('khatma.finishedTitle')
                              : `${t('khatma.day')} ${num(currentDay, lang)} ${t('khatma.of')} ${num(plan.days, lang)}`}
                          </T>
                        </View>
                        <T
                          variant="display"
                          color={colors.heroInk}
                          style={{ fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}
                        >
                          {`${stats.percent}%`}
                        </T>
                      </View>

                      {live ? (
                        <>
                          <View style={[styles.progressTrack, { backgroundColor: colors.heroRule, marginTop: space(3) }]}>
                            <View
                              style={[
                                styles.progressFill,
                                {
                                  width: `${Math.min(100, Math.round((live.position / KHATMA_PAGES) * 100))}%`,
                                  backgroundColor: colors.heroInk,
                                },
                              ]}
                            />
                          </View>
                          <View style={[styles.khStats, { flexDirection: rtl ? 'row-reverse' : 'row', borderTopColor: colors.heroRule }]}>
                            <HeroStat
                              label={t('quran.pagesShort')}
                              value={`${num(live.position, lang)}/${num(KHATMA_PAGES, lang)}`}
                              colors={colors}
                            />
                            <HeroStat
                              label={t('khatma.daysUnit')}
                              value={`${num(live.daysDone, lang)}/${num(plan.days, lang)}`}
                              colors={colors}
                            />
                            <HeroStat label={t('khatma.daysLeft')} value={num(live.daysLeft, lang)} colors={colors} />
                          </View>
                        </>
                      ) : null}

                      <T variant="tiny" color={colors.heroMuted} style={{ marginTop: space(3) }}>
                        {`${dayLabel(plan.startDate, lang)} ${plan.startDate.slice(0, 4)} · ${plan.days} ${t('khatma.daysUnit')}`}
                      </T>
                    </View>

                    {/* B. Today's portion: the one thing to do */}
                    {stats.complete ? (
                      <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
                        <View style={{ alignItems: 'center', gap: space(2), paddingVertical: space(2) }}>
                          <Icon name="check" size={26} color={colors.primary} strokeWidth={2.6} />
                          <T variant="title" weight="semibold" color={colors.primary}>
                            {t('khatma.finishedTitle')}
                          </T>
                          <T variant="small" color={colors.textMuted} align="center">
                            {t('khatma.completeNote')}
                          </T>
                          <T variant="tiny" color={colors.textFaint}>
                            {`${num(KHATMA_PAGES, lang)} ${t('quran.pagesShort')} · ${num(stats.percent, lang)}%`}
                          </T>
                          <Button
                            label={t('khatma.startNew')}
                            icon="refresh"
                            onPress={confirmClear}
                            disabled={busy}
                          />
                        </View>
                      </Card>
                    ) : focus.state === 'upcoming' && !focusDay ? (
                      <Card>
                        <T variant="small" color={colors.textMuted}>
                          {t('khatma.startsOn').replace('{date}', `${dayLabel(plan.startDate, lang)} ${plan.startDate.slice(0, 4)}`)}
                        </T>
                      </Card>
                    ) : live ? (
                      <Card>
                        <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                          <T variant="tiny" weight="semibold" color={colors.primary} style={{ flex: 1 }}>
                            {live.surplus > 0
                              ? t('khatma.carriedPortion')
                              : focusDone
                                ? t('khatma.nextPortion')
                                : t('khatma.todayPortion')}
                          </T>
                          {focus.delayDays > 0 ? (
                            <View style={[styles.chip, { borderColor: colors.warning, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                              <Icon name="clock" size={12} color={colors.warning} />
                              <T variant="tiny" weight="medium" color={colors.warning}>
                                {delayText}
                              </T>
                            </View>
                          ) : live.surplus > 0 ? (
                            <View style={[styles.chip, { borderColor: colors.success, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                              <T variant="tiny" weight="medium" color={colors.success}>
                                {t('khatma.surplus').replace('{pages}', num(live.surplus, lang))}
                              </T>
                            </View>
                          ) : null}
                        </View>

                        <T
                          variant="display"
                          weight="semibold"
                          style={{ marginTop: space(2), writingDirection: 'ltr', alignSelf: rtl ? 'flex-end' : 'flex-start' }}
                        >
                          {`${num(live.fromPage, lang)}–${num(live.toPage, lang)}`}
                        </T>
                        <T variant="small" color={colors.textMuted} style={{ marginTop: space(1) }}>
                          {`${num(live.toPage - live.fromPage + 1, lang)} ${t('quran.pagesShort')} · ${khatmaPortionRangeLabel(
                            live.fromPage,
                            live.toPage,
                            (n) => num(n, lang),
                          )}`}
                        </T>

                        {focusDone ? (
                          <View style={[styles.doneRow, { backgroundColor: colors.primarySoft, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                            <Icon name="check" size={16} color={colors.primary} />
                            <T variant="small" weight="semibold" color={colors.primary}>
                              {t('khatma.done')}
                            </T>
                          </View>
                        ) : (
                          <Button
                            label={t('khatma.markDone')}
                            icon="check"
                            onPress={() => (focusDay ? complete(focusDay) : undefined)}
                            disabled={busy || !focusDay}
                            style={{ marginTop: space(4) }}
                          />
                        )}

                        {/* C. Collapsible: update the page reached */}
                        <Pressable
                          onPress={() => setShowPage((v) => !v)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showPage }}
                          style={[styles.expandRow, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                        >
                          <View style={{ flex: 1 }}>
                            <T variant="tiny" color={colors.textFaint}>
                              {t('khatma.pageReached')}
                            </T>
                            <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }]}>
                              <T variant="h2" weight="semibold" color={colors.primary} style={{ fontVariant: ['tabular-nums'] }}>
                                {num(sliderValue, lang)}
                              </T>
                              <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                                {`${t('common.of')} ${num(KHATMA_PAGES, lang)} · ${t('khatma.remainingLine')
                                  .replace('{remaining}', num(live.remaining, lang))
                                  .replace('{days}', num(live.daysLeft, lang))}`}
                              </T>
                            </View>
                          </View>
                          <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
                        </Pressable>

                        {showPage ? (
                          <View style={{ marginTop: space(2) }}>
                            <T variant="tiny" color={colors.textFaint}>
                              {t('khatma.sliderHint')}
                            </T>
                            <PageSlider
                              min={1}
                              max={KHATMA_PAGES}
                              value={sliderValue}
                              onChange={setDraftPage}
                              onCommit={commitPage}
                              disabled={busy}
                              accessibilityLabel={t('khatma.pageReached')}
                              format={(value) => num(value, lang)}
                            />
                            <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                              <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                                {t('khatma.remainingLine')
                                  .replace('{remaining}', num(live.remaining, lang))
                                  .replace('{days}', num(live.daysLeft, lang))}
                              </T>
                              {plan.page !== undefined ? (
                                <Pressable
                                  onPress={undoPage}
                                  disabled={busy}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('khatma.undoPage')}
                                  hitSlop={8}
                                >
                                  <T variant="tiny" weight="medium" color={colors.primary}>
                                    {t('khatma.undoPage')}
                                  </T>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                        ) : null}
                      </Card>
                    ) : null}

                    {/* D. Destructive action: quiet, and confirmed */}
                    <Pressable
                      onPress={confirmClear}
                      disabled={busy}
                      accessibilityRole="button"
                      hitSlop={8}
                      style={{ alignSelf: 'center', paddingVertical: space(2) }}
                    >
                      <T variant="tiny" weight="medium" color={colors.error}>
                        {t('khatma.clear')}
                      </T>
                    </Pressable>
                  </View>
                ) : (
                  <Card>
                    <View style={[styles.khatmaIntro, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <View style={[styles.khatmaIcon, { backgroundColor: colors.primarySoft }]}>
                        <Icon name="book" size={18} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <T variant="body" weight="medium">
                          {t('khatma.createTitle')}
                        </T>
                        <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                          {t('khatma.createBody')}
                        </T>
                      </View>
                    </View>

                    {/* What the default plan means, in one line, before he commits */}
                    <View style={[styles.summary, { backgroundColor: colors.primarySoft, marginTop: space(4) }]}>
                      <T variant="small" weight="semibold" color={colors.primary}>
                        {`${num(days, lang)} ${t('khatma.daysUnit')} · ${pagesPerDay.min === pagesPerDay.max
                          ? num(pagesPerDay.min, lang)
                          : `${num(pagesPerDay.min, lang)}–${num(pagesPerDay.max, lang)}`} ${t('quran.pagesShort')} ${t('khatma.perDay')}`}
                      </T>
                      <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                        {t('khatma.endsOn').replace('{date}', endLabel)}
                      </T>
                    </View>

                    <Button
                      label={t('khatma.startWithDays').replace('{days}', num(days, lang))}
                      icon="plus"
                      onPress={create}
                      disabled={busy}
                      style={{ marginTop: space(3) }}
                    />

                    {/* Everything else is optional, so it stays folded away */}
                    <Pressable
                      onPress={() => setShowOptions((v) => !v)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: showOptions }}
                      style={[styles.expandRow, { borderTopColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                    >
                      <T variant="small" weight="medium" color={colors.textMuted} style={{ flex: 1 }}>
                        {t('khatma.moreOptions')}
                      </T>
                      <Icon name="chevron" size={14} color={colors.textFaint} flip={!showOptions ? rtl : !rtl} />
                    </Pressable>

                    {showOptions ? (
                      <View style={{ marginTop: space(2) }}>
                        <T variant="tiny" weight="medium" color={colors.textMuted}>
                          {t('khatma.duration')}
                        </T>
                        <View style={[styles.presets, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                          {[7, 30, 60, 90, 180, 365].map((option) => (
                            <Pressable
                              key={option}
                              onPress={() => setDays(option)}
                              accessibilityRole="button"
                              accessibilityState={{ selected: days === option }}
                              style={[
                                styles.preset,
                                {
                                  borderColor: days === option ? colors.primary : colors.border,
                                  backgroundColor: days === option ? colors.primarySoft : 'transparent',
                                },
                              ]}
                            >
                              <T variant="tiny" weight={days === option ? 'semibold' : 'regular'} color={days === option ? colors.primary : colors.textMuted}>
                                {num(option, lang)}
                              </T>
                            </Pressable>
                          ))}
                        </View>
                        <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                          <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                            {t('khatma.customDays')}
                          </T>
                          <Stepper value={days} min={1} max={KHATMA_PAGES} onChange={setDays} />
                        </View>

                        {days === KHATMA_JUZ ? (
                          <T variant="tiny" color={colors.primary} style={{ marginTop: space(2) }}>
                            {t('khatma.juzPlan')}
                          </T>
                        ) : null}

                        <View style={[styles.startRow, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                          <View style={{ flex: 1.5 }}>
                            <T variant="tiny" weight="medium" color={colors.textMuted}>
                              {t('khatma.startDate')}
                            </T>
                            <Pressable
                              onPress={() => setPickingDate(true)}
                              accessibilityRole="button"
                              style={[styles.dateField, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                            >
                              <Icon name="calendar" size={16} color={colors.primary} />
                              <T variant="small" weight="medium" style={{ flex: 1 }} numberOfLines={1}>
                                {startLabel}
                              </T>
                            </Pressable>
                          </View>
                          <View style={{ flex: 1 }}>
                            <T variant="tiny" weight="medium" color={colors.textMuted}>
                              {t('khatma.startPage')}
                            </T>
                            <Field
                              value={startPageInput}
                              onChangeText={setStartPageInput}
                              keyboardType="number-pad"
                              placeholder="1"
                              placeholderTextColor={colors.textFaint}
                              accessibilityLabel={t('khatma.startPage')}
                              style={[
                                styles.pageInput,
                                { width: '100%', marginTop: space(2), borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text },
                              ]}
                            />
                          </View>
                        </View>
                      </View>
                    ) : null}

                  </Card>
                )}
              </View>

              {plan && stats ? (
                <SectionHeader title={t('khatma.schedule')} action={t('khatma.jumpToToday')} onAction={jumpToCurrent} />
              ) : null}
            </View>
          </>
        }
        ItemSeparatorComponent={() => <View style={{ height: space(2) }} />}
        renderItem={({ item: d }) => {
          const done = plan?.completed.includes(d.day) ?? false;
          const isToday = d.date === today;
          const missed = !!plan && !done && d.date < today;
          const isFocus = !!plan && focus.source === 'khatma' && d.day === focus.day;
          const canToggle = !!plan && (done || d.date <= today);
          const accent = isFocus ? colors.primary : missed ? colors.warning : colors.border;
          return (
            <Pressable
              disabled={!canToggle || busy}
              onPress={() => (done ? unmark(d.day) : complete(d))}
              accessibilityRole="button"
              accessibilityLabel={`${done ? t('khatma.undoMark') : t('khatma.markDone')} · ${d.day}`}
              style={[
                styles.dayRow,
                {
                  backgroundColor: isFocus ? colors.primarySoft : colors.surface,
                  borderColor: accent,
                  opacity: done && !isFocus ? 0.72 : 1,
                  flexDirection: rtl ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View
                style={[
                  styles.num,
                  {
                    backgroundColor: done ? colors.primary : isFocus ? colors.surface : colors.surfaceAlt,
                    borderWidth: missed ? 1 : 0,
                    borderColor: colors.warning,
                  },
                ]}
              >
                {done ? (
                  <Icon name="check" size={14} color={colors.onPrimary} />
                ) : (
                  <T variant="tiny" weight="medium" color={missed ? colors.warning : isFocus ? colors.primary : colors.textMuted}>
                    {num(d.day, lang)}
                  </T>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <T variant="small" weight={isFocus ? 'semibold' : 'regular'}>
                  {`${dayLabel(d.date, lang)} ${d.date.slice(0, 4)}`}
                </T>
                <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }} numberOfLines={1}>
                  {khatmaPortionRangeLabel(d.fromPage, d.toPage, (n) => num(n, lang))}
                </T>
              </View>
              <View style={{ alignItems: rtl ? 'flex-start' : 'flex-end', gap: 2 }}>
                <T variant="small" weight="semibold" style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}>
                  {`${num(d.fromPage, lang)}–${num(d.toPage, lang)}`}
                </T>
                <T variant="tiny" color={missed ? colors.warning : isFocus ? colors.primary : colors.textFaint}>
                  {done
                    ? t('khatma.undoMark')
                    : isFocus
                      ? isToday
                        ? t('khatma.today')
                        : t('khatma.current')
                      : missed
                        ? t('khatma.missed')
                        : d.juz
                          ? `${t('quran.juzLabel')} ${num(d.juz, lang)}`
                          : ''}
                </T>
              </View>
            </Pressable>
          );
        }}
      />
      <DatePickerSheet
        open={pickingDate}
        value={startDate}
        title={t('khatma.startDate')}
        onClose={() => setPickingDate(false)}
        onChange={setStartDate}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageInput: {
    width: 88,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    textAlign: 'center',
    fontFamily: 'PlexMedium',
    fontSize: 16,
  },
  presets: { flexWrap: 'wrap', gap: space(2), marginTop: space(2) },
  preset: {
    minWidth: 52,
    height: 34,
    paddingHorizontal: space(3),
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wirdRow: { alignItems: 'center', gap: space(4) },
  statGrid: { gap: space(2) },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  positionRow: { alignItems: 'center', gap: space(2), paddingTop: space(3), marginTop: space(4), borderTopWidth: StyleSheet.hairlineWidth },
  hifzRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  num: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  khatmaIntro: { alignItems: 'center', gap: space(3), marginBottom: space(4) },
  khatmaIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { alignItems: 'center', gap: space(3) },
  dateField: { alignItems: 'center', gap: space(2), marginTop: space(2), paddingHorizontal: space(3), height: 44, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  delayChip: { alignSelf: 'flex-start', alignItems: 'center', gap: space(1), marginTop: space(2), paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  progressTrack: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: radius.pill },
  dayRow: { alignItems: 'center', gap: space(3), marginHorizontal: space(4), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },

  // Khatma hero
  khHero: { borderRadius: space(3), padding: space(4) },
  khHeroTop: { alignItems: 'flex-end', gap: space(3) },
  khStats: { marginTop: space(3), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth },

  // Today's portion
  chips: { alignItems: 'center', gap: space(2) },
  chip: { alignItems: 'center', gap: space(1), paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  doneRow: { alignItems: 'center', justifyContent: 'center', gap: space(2), marginTop: space(4), paddingVertical: space(3), borderRadius: radius.md },
  expandRow: { alignItems: 'center', gap: space(2), marginTop: space(4), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth },

  // Create form
  summary: { marginTop: space(3), padding: space(3), borderRadius: radius.md },
  startRow: { gap: space(3), marginTop: space(4) },
});