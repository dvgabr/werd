import { weekdayShort } from '../../src/lib/hijri';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { Button, Segmented, Stepper } from '../../src/components/controls';
import { DatePickerSheet } from '../../src/components/DatePicker';
import { radius, space } from '../../src/theme';
import { dayKey, dayLabel, num } from '../../src/lib/format';
import { WeekBars } from '../../src/components/Bars';
import { quranPeriod, quranProgress } from '../../src/lib/quran-progress';
import { activeWird, unitLabel } from '../../src/lib/quran-wird';
import { surahLabel } from '../../src/content';
import { TOPIC_AYAH_COUNT, TOPIC_COUNT } from '../../src/data/topics';
import { KHATMA_JUZ, KHATMA_PAGES, khatmaPagesPerDay, khatmaStats, type KhatmaDay } from '../../src/lib/khatma';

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
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState(() => dayKey(new Date()));
  const [pickingDate, setPickingDate] = useState(false);
  const [busy, setBusy] = useState(false);
  // A khatma can span a year, so the picked date always carries its year.
  const startLabel = `${dayLabel(startDate, lang)} ${startDate.slice(0, 4)}`;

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
  const schedule = stats?.schedule ?? [];
  const pagesPerDay = khatmaPagesPerDay(days);
  const focusDay = plan && focus.source === 'khatma' ? schedule.find((d) => d.day === focus.day) ?? null : null;
  const currentDay = focus.day ?? stats?.today?.day ?? (plan ? (stats?.state === 'upcoming' ? 1 : plan.days) : 1);
  const delayText = (focus.source === 'khatma' ? t('quran.behindDays') : t('quran.noReadingDays')).replace(
    '{days}',
    num(focus.delayDays, lang),
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await createKhatma(days, startDate);
    } catch {
      // The store reports the failed write; the form stays as it is.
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

  return (
    <Screen scroll={false}>
      <FlatList
        data={schedule}
        keyExtractor={(d) => String(d.day)}
        initialNumToRender={14}
        maxToRenderPerBatch={14}
        windowSize={7}
        removeClippedSubviews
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
                      <T variant="tiny" color={colors.textFaint} style={{fontSize:10}}>{t('quran.totalPages')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.pagesTotal)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{fontSize:10}}>{t('quran.juz')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.juz)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{fontSize:10}}>{t('quran.streak')}</T>
                      <T variant="title" weight="semibold" style={{ writingDirection: 'ltr' }}>{String(progress.streak)}</T>
                    </View>
                    <View style={styles.stat}>
                      <T variant="tiny" color={colors.textFaint} style={{fontSize:10}}>{t('quran.avg')}</T>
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

              <View>
                <SectionHeader title={t('khatma.title')} />
                {plan && stats ? (
                  <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
                    <View style={[styles.khatmaHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <View style={{ flex: 1 }}>
                        <T variant="tiny" color={colors.primary}>
                          {t('khatma.progressLabel')}
                        </T>
                        <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(1) }}>
                          {stats.complete
                            ? t('khatma.finishedTitle')
                            : `${t('khatma.day')} ${num(currentDay, lang)} ${t('khatma.of')} ${num(plan.days, lang)}`}
                        </T>
                        <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                          {`${dayLabel(plan.startDate, lang)} ${plan.startDate.slice(0, 4)} · ${plan.days} ${t('khatma.daysUnit')}`}
                        </T>
                      </View>
                      <ProgressRing percent={stats.percent} size={84}>
                        <T variant="title" weight="semibold" color={colors.primary}>
                          {`${stats.percent}%`}
                        </T>
                      </ProgressRing>
                    </View>

                    <T variant="tiny" color={colors.primary} style={{ marginTop: space(3) }}>
                      {`${stats.pagesDone} / ${KHATMA_PAGES} ${t('quran.pagesShort')} · ${stats.daysDone} / ${plan.days} ${t('khatma.daysUnit')}`}
                    </T>

                    {stats.complete ? (
                      <T variant="small" weight="semibold" color={colors.primary} style={{ marginTop: space(3) }}>
                        {t('khatma.completeNote')}
                      </T>
                    ) : focus.state === 'upcoming' || !focusDay ? (
                      <T variant="small" color={colors.primary} style={{ marginTop: space(3) }}>
                        {t('khatma.startsOn').replace('{date}', `${dayLabel(plan.startDate, lang)} ${plan.startDate.slice(0, 4)}`)}
                      </T>
                    ) : (
                      <View style={[styles.portion, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        <View style={{ flex: 1 }}>
                          <T variant="tiny" color={colors.primary}>
                            {focus.date === today ? t('khatma.todayPortion') : t('khatma.currentPortion')}
                          </T>
                          <T variant="body" weight="semibold" color={colors.primary} style={{ marginTop: 2 }}>
                            {`${t('khatma.pages')} ${num(focusDay.fromPage, lang)}–${num(focusDay.toPage, lang)}`}
                          </T>
                          <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
                            {`${num(focusDay.pages, lang)} ${t('quran.pagesShort')} · ${num(focus.verses, lang)} ${t(
                              'quran.versesShort',
                            )}${focus.juz ? ` · ${t('quran.juzLabel')} ${num(focus.juz, lang)}` : ''}`}
                          </T>
                          {focus.delayDays > 0 ? (
                            <T variant="tiny" weight="medium" color={colors.warning} style={{ marginTop: 2 }}>
                              {delayText}
                            </T>
                          ) : null}
                        </View>
                        {plan.completed.includes(focusDay.day) ? (
                          <View style={[styles.doneBadge, { backgroundColor: colors.primary }]}>
                            <Icon name="check" size={14} color={colors.onPrimary} />
                            <T variant="tiny" weight="semibold" color={colors.onPrimary}>
                              {t('khatma.done')}
                            </T>
                          </View>
                        ) : (
                          <Button
                            label={t('khatma.markDone')}
                            onPress={() => complete(focusDay)}
                            disabled={busy}
                            style={{ height: 44 }}
                          />
                        )}
                      </View>
                    )}

                    <Button
                      variant="ghost"
                      label={t('khatma.clear')}
                      onPress={clear}
                      disabled={busy}
                      style={{ marginTop: space(3) }}
                    />
                  </Card>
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
                    <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <T variant="body" style={{ flex: 1 }}>
                        {t('khatma.duration')}
                      </T>
                      <Stepper value={days} min={1} max={KHATMA_PAGES} onChange={setDays} />
                    </View>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
                      {pagesPerDay.min === pagesPerDay.max
                        ? `${pagesPerDay.min} ${t('quran.pagesShort')} ${t('khatma.perDay')}`
                        : `${pagesPerDay.min}–${pagesPerDay.max} ${t('quran.pagesShort')} ${t('khatma.perDay')}`}
                    </T>
                    {days === KHATMA_JUZ ? (
                      <T variant="tiny" color={colors.primary} style={{ marginTop: space(1) }}>
                        {t('khatma.juzPlan')}
                      </T>
                    ) : null}
                    <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                      <T variant="body" style={{ flex: 1 }}>
                        {t('khatma.startDate')}
                      </T>
                    </View>
                    <Pressable
                      onPress={() => setPickingDate(true)}
                      style={[styles.dateField, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                    >
                      <Icon name="calendar" size={16} color={colors.primary} />
                      <T variant="body" weight="medium" style={{ flex: 1 }}>
                        {startLabel}
                      </T>
                      <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                    </Pressable>
                    <Button
                      label={t('khatma.start')}
                      icon="plus"
                      onPress={create}
                      disabled={busy}
                      style={{ marginTop: space(4) }}
                    />
                  </Card>
                )}
              </View>

              {plan && stats ? <SectionHeader title={t('khatma.schedule')} /> : null}
            </View>
          </>
        }
        ItemSeparatorComponent={() => <View style={{ height: space(2) }} />}
        renderItem={({ item: d }) => {
          const done = plan?.completed.includes(d.day) ?? false;
          const isToday = d.date === today;
          const isFocus = plan && focus.source === 'khatma' && d.day === focus.day;
          const canComplete = !!plan && !done && d.date <= today;
          return (
            <Pressable
              disabled={!canComplete || busy}
              onPress={() => complete(d)}
              style={[
                styles.dayRow,
                {
                  backgroundColor: colors.surface,
                  borderColor: isFocus ? colors.primary : colors.border,
                  flexDirection: rtl ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View style={[styles.num, { backgroundColor: done || isFocus ? colors.primarySoft : colors.surfaceAlt }]}>
                <T variant="tiny" weight="medium" color={isFocus ? colors.primary : colors.textMuted}>
                  {num(d.day, lang)}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="small" weight={isFocus ? 'semibold' : 'regular'}>
                  {`${dayLabel(d.date, lang)} ${d.date.slice(0, 4)}`}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {`${t('khatma.pages')} ${num(d.fromPage, lang)}–${num(d.toPage, lang)}${
                    d.juz ? ` · ${t('quran.juzLabel')} ${num(d.juz, lang)}` : ''
                  }`}
                </T>
              </View>
              {done ? (
                <Icon name="check" size={16} color={colors.primary} />
              ) : isFocus ? (
                <T variant="tiny" weight="medium" color={colors.primary}>
                  {isToday ? t('khatma.today') : t('khatma.current')}
                </T>
              ) : null}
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
  wirdRow: { alignItems: 'center', gap: space(4) },
  statGrid: { gap: space(2) },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  positionRow: { alignItems: 'center', gap: space(2), paddingTop: space(3), marginTop: space(4), borderTopWidth: StyleSheet.hairlineWidth },
  hifzRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  num: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  khatmaHead: { alignItems: 'center', gap: space(4) },
  khatmaIntro: { alignItems: 'center', gap: space(3), marginBottom: space(4) },
  khatmaIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { alignItems: 'center', gap: space(3) },
  dateField: { alignItems: 'center', gap: space(2), marginTop: space(2), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  portion: { alignItems: 'center', gap: space(3), marginTop: space(4), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  doneBadge: { flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill },
  delayChip: { alignSelf: 'flex-start', alignItems: 'center', gap: space(1), marginTop: space(2), paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  dayRow: { alignItems: 'center', gap: space(3), marginHorizontal: space(4), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
});
