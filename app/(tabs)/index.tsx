import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { Meter } from '../../src/components/Bars';
import { Sheet } from '../../src/components/Sheet';
import { Stepper } from '../../src/components/controls';
import { PrayerRow, statusColor } from '../../src/features/prayers/PrayerRow';
import { PrayerSheet } from '../../src/features/prayers/PrayerSheet';
import { radius, space } from '../../src/theme';
import { clock, dayKey, ltr, num, percentLabel } from '../../src/lib/format';
import { gregorianLabel, hijriLabel, weekdayName } from '../../src/lib/hijri';
import { currentPrayer, currentPrayerEnd, nextPrayer, scheduleFor } from '../../src/lib/prayer';
import { buildDayItems, completedCount, currentStreak, dayPercent, optionalPercent, prayersDue } from '../../src/lib/report';
import { fastingKind, FASTING_LABELS } from '../../src/lib/fasting';
import { useRangeStats } from '../../src/hooks/useRangeStats';
import { hadiths, tafsirs, adhkarByGroup, adhkar } from '../../src/data/content';
import type { PrayerKey } from '../../src/types';

export default function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();

  const settings = useStore((s) => s.settings);
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const prayers = useStore((s) => s.prayers);
  const setActivityValue = useStore((s) => s.setActivityValue);
  const toggleActivity = useStore((s) => s.toggleActivity);

  const [now, setNow] = useState(new Date());
  const [prayerSheet, setPrayerSheet] = useState<PrayerKey | null>(null);
  const [contentSheet, setContentSheet] = useState<null | 'hadith' | 'tafsir'>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const stats = useRangeStats(30);
  const todayKey = dayKey(now);
  const times = useMemo(() => scheduleFor(now, settings), [now, settings]);
  const next = useMemo(() => nextPrayer(settings, now), [settings, now]);
  const current = useMemo(() => currentPrayer(settings, now), [settings, now]);
  const currentEnd = useMemo(() => currentPrayerEnd(settings, now), [settings, now]);
  const todayHijri = useMemo(() => hijriLabel(now, lang, settings.hijriOffset), [now, lang, settings.hijriOffset]);

  const items = useMemo(
    () =>
      buildDayItems({
        date: now,
        dateKey: todayKey,
        todayKey,
        now,
        activities,
        records,
        prayers,
        times,
        settings,
      }),
    [now, todayKey, activities, records, prayers, times, settings],
  );

  const percent = dayPercent(items);
  const optional = optionalPercent(items);
  const counts = completedCount(items);
  const due = prayersDue(todayKey, times, now, todayKey);
  const nextActivity = items.find((i) => i.kind === 'activity' && i.percent < 100 && i.target > 0);
  const remainingMin = Math.max(0, Math.round((next.at.getTime() - now.getTime()) / 60000));

  const quran = activities.find((a) => a.key === 'quran_wird');
  const dhikr = activities.find((a) => a.key === 'dhikr');
  const fasting = activities.find((a) => a.key === 'fasting');
  const fastKind = fastingKind(now, settings.hijriOffset);

  const dayIndex = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
  const hadith = hadiths[dayIndex % hadiths.length];
  const tafsir = tafsirs[dayIndex % tafsirs.length];

  const bump = (fn: () => void) => {
    if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
    fn();
  };

  const morning = adhkarByGroup('morning');
  const after = adhkarByGroup('after');
  const adhkarActivity = (key: string) => activities.find((a) => a.key === key);
  const adhkarDone = (key: string) => {
    const a = adhkarActivity(key);
    if (!a) return { done: 0, total: 0 };
    return { done: records[a.id]?.value ?? 0, total: a.target };
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View style={[styles.headerTop, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <T variant="small" color={colors.textMuted}>
            {t('today.greeting')}
          </T>
          <Pressable onPress={() => router.push('/settings/location')} style={[styles.city, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Icon name="location" size={14} color={colors.primary} />
            <T variant="tiny" color={colors.textMuted}>
              {settings.city}
            </T>
          </Pressable>
        </View>
        <T variant="display" style={{ marginTop: space(3) }}>
          {todayHijri}
        </T>
        <T variant="small" color={colors.textFaint} style={{ marginTop: 2 }}>
          {`${weekdayName(now, lang)} · ${gregorianLabel(now, lang)}`}
        </T>
      </View>

      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <View style={[styles.nextRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.primary} weight="medium" style={{ letterSpacing: 0.6 }}>
                {t('today.next')}
              </T>
              <View style={[styles.nextNameRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="h1" weight="semibold" style={{ marginTop: 2 }}>
                  {t(`prayer.${next.key}`)}
                </T>
                <T variant="h1" weight="medium" color={colors.textMuted} style={{ marginTop: 2 }}>
                  {clock(next.at, lang)}
                </T>
              </View>
              <View style={[styles.countdownRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="clock" size={15} color={colors.textMuted} />
                <T variant="body" weight="medium" color={colors.textMuted} style={{ fontVariant: ['tabular-nums'] }}>
                  {remainingMin > 60
                    ? `${t('today.remaining')} ${Math.floor(remainingMin / 60)} س ${remainingMin % 60} د`
                    : `${t('today.remaining')} ${remainingMin} د`}
                </T>
              </View>
            </View>
            {current ? (
              <View style={[styles.currentBox, { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                <T variant="tiny" color={colors.textMuted}>
                  {t('today.current')}
                </T>
                <T variant="body" weight="semibold" color={statusColor(prayers[current]?.status ?? 'none', colors)}>
                  {t(`prayer.${current}`)}
                </T>
                <T variant="tiny" color={colors.textFaint}>
                  {currentEnd && currentEnd.getDate() === now.getDate() ? `${t('today.until')} ${clock(currentEnd, lang)}` : ''}
                </T>
              </View>
            ) : null}
          </View>
        </Card>

        <Card>
          <View style={[styles.progressRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <ProgressRing percent={percent} size={112} stroke={10}>
              <T variant="h2" weight="semibold">
                {percentLabel(percent, lang)}
              </T>
            </ProgressRing>
            <View style={{ flex: 1, gap: space(2) }}>
              <T variant="tiny" color={colors.textFaint} weight="medium" style={{ letterSpacing: 0.6 }}>
                {t('today.progress')}
              </T>
              <T variant="body" weight="medium">
                {`${counts.completed} ${t('common.of')} ${counts.total} ${t('today.activities')}`}
              </T>
              <View style={[styles.streakRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.flame, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="flame" size={14} color={colors.primary} />
                </View>
                <T variant="small" color={colors.textMuted}>
                  {`${t('today.streak')} ${currentStreak(stats.percents, todayKey)} ${t('today.streakUnit')}`}
                </T>
              </View>
              <Meter percent={percent} height={5} />
              <T variant="tiny" color={colors.textFaint}>
                {`${t('today.optional')} ${ltr(percentLabel(optional, lang))}`}
              </T>
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('today.prayers')} action={t('prayer.monthView')} onAction={() => router.push('/prayers')} />
          <Card padded={false} style={{ paddingHorizontal: space(4), paddingVertical: space(1) }}>
            {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).map((key, idx) => (
              <View key={key} style={idx < 4 ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border } : undefined}>
                <PrayerRow
                  name={t(`prayer.${key}`)}
                  time={clock(times[key], lang)}
                  status={prayers[key]?.status ?? 'none'}
                  due={due.includes(key)}
                  next={key === next.key}
                  onPress={due.includes(key) ? () => setPrayerSheet(key) : undefined}
                />
              </View>
            ))}
          </Card>
        </View>

        {nextActivity ? (
          <View>
            <SectionHeader title={t('today.nextActivity')} />
            <Card padded={false}>
              <Pressable
                onPress={() => router.navigate('/worship')}
                style={[styles.nextAct, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name={nextActivity.category === 'quran' ? 'book' : nextActivity.category === 'adhkar' ? 'beads' : 'star'} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {lang === 'ar' ? nextActivity.titleAr : nextActivity.titleEn}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${num(nextActivity.done, lang)} ${t('common.of')} ${num(nextActivity.target, lang)}`}
                  </T>
                </View>
                <Pressable
                  onPress={() => bump(() => (nextActivity.activityId ? toggleActivity(nextActivity.activityId) : undefined))}
                  style={[styles.quickBtn, { backgroundColor: colors.primary }]}
                >
                  <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={2.6} />
                </Pressable>
              </Pressable>
            </Card>
          </View>
        ) : null}

        <View>
          <SectionHeader title={t('today.adhkar')} action={t('today.openAll')} onAction={() => router.navigate('/adhkar')} />
          <Card padded={false}>
            <Pressable
              onPress={() => router.push('/adhkar/morning')}
              style={[styles.adhkarRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="sun" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('adhkar.morning')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {`${num(adhkarDone('adhkar_morning').done, lang)} ${t('common.of')} ${num(morning.length, lang)}`}
                </T>
              </View>
              <Meter percent={(adhkarDone('adhkar_morning').done / Math.max(1, morning.length)) * 100} height={5} />
            </Pressable>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            <Pressable
              onPress={() => router.push('/adhkar/after')}
              style={[styles.adhkarRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="beads" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('adhkar.after')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {`${num(adhkarDone('adhkar_after').done, lang)} ${t('common.of')} ${num(after.length, lang)}`}
                </T>
              </View>
              <Meter percent={(adhkarDone('adhkar_after').done / Math.max(1, after.length)) * 100} height={5} />
            </Pressable>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('today.content')} />
          <Card padded={false}>
            <Pressable
              onPress={() => router.push('/hadith')}
              style={[styles.adhkarRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="list" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('hadith.title')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('hadith.one')}
                </T>
              </View>
              <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
            </Pressable>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            <Pressable
              onPress={() => router.push('/tafsir')}
              style={[styles.adhkarRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="book" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('tafsir.title')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('tafsir.one')}
                </T>
              </View>
              <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
            </Pressable>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('today.wird')} action={t('quran.open')} onAction={() => router.push('/quran')} />
          <Card padded={false}>
            {quran ? (
              <View style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="book" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {t('quran.portion')}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${num(quran.target, lang)} ${lang === 'ar' ? quran.unitAr ?? '' : quran.unitEn ?? ''}`}
                  </T>
                </View>
                <Stepper
                  value={records[quran.id]?.value ?? 0}
                  max={Math.max(quran.target, records[quran.id]?.value ?? 0)}
                  onChange={(v) => bump(() => setActivityValue(quran.id, v))}
                />
              </View>
            ) : null}
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            <Pressable
              onPress={() => setContentSheet('hadith')}
              style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="list" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('today.hadith')}
                </T>
                <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ marginTop: 2 }}>
                  {hadith?.source}
                </T>
              </View>
              <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
            </Pressable>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            <Pressable
              onPress={() => setContentSheet('tafsir')}
              style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="book" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('today.tafsir')}
                </T>
                <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ marginTop: 2 }}>
                  {tafsir ? `${tafsir.surah} · ${num(tafsir.numberInSurah, lang)}` : ''}
                </T>
              </View>
              <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
            </Pressable>
          </Card>
        </View>

        {dhikr ? (
          <View>
            <SectionHeader title={t('today.dhikr')} />
            <Pressable
              onPress={() => bump(() => setActivityValue(dhikr.id, (records[dhikr.id]?.value ?? 0) + 1))}
              onLongPress={() => bump(() => setActivityValue(dhikr.id, 0))}
              style={[styles.dhikrCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('today.dhikr')}
            >
              <T variant="display" color={colors.text} style={{ fontSize: 24, textAlign: 'center' }}>
                {(adhkar.find((d) => d.id === 'm17') ?? adhkar[0]).title}
              </T>
              <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(3), writingDirection: 'ltr' }}>
                {`${num(records[dhikr.id]?.value ?? 0, lang)} / ${num(dhikr.target, lang)}`}
              </T>
              <View style={[styles.dhikrMeter, { width: '70%' }]}>
                <Meter percent={((records[dhikr.id]?.value ?? 0) / dhikr.target) * 100} />
              </View>
            </Pressable>
          </View>
        ) : null}

        <View>
          <SectionHeader title={t('today.fasting')} action={t('common.open')} onAction={() => router.push('/fasting')} />
          <Card padded={false}>
            {fastKind !== 'none' && fasting ? (
              <Pressable
                onPress={() => bump(() => toggleActivity(fasting.id))}
                style={[styles.wirdRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="moon" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {t('today.fastingDay')}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {lang === 'ar' ? FASTING_LABELS[fastKind].ar : FASTING_LABELS[fastKind].en}
                  </T>
                </View>
                <Icon
                  name={records[fasting.id]?.completed ? 'check' : 'plus'}
                  size={18}
                  color={records[fasting.id]?.completed ? colors.primary : colors.textFaint}
                  strokeWidth={2.4}
                />
              </Pressable>
            ) : (
              <View style={{ padding: space(4) }}>
                <T variant="small" color={colors.textFaint}>
                  {t('today.notFastingDay')}
                </T>
              </View>
            )}
          </Card>
        </View>
      </View>

      <PrayerSheet
        prayer={prayerSheet}
        visible={prayerSheet !== null}
        onClose={() => setPrayerSheet(null)}
        scheduled={prayerSheet ? clock(times[prayerSheet], lang) : ''}
      />

      <Sheet open={contentSheet !== null} onClose={() => setContentSheet(null)} title={contentSheet === 'hadith' ? t('today.hadith') : t('today.tafsir')}>
        {contentSheet === 'hadith' && hadith ? (
          <View>
            <T variant="body" style={{ lineHeight: 28 }}>
              {hadith.text}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
              {`${t('adhkar.source')}: ${hadith.source}`}
            </T>
          </View>
        ) : null}
        {contentSheet === 'tafsir' && tafsir ? (
          <View>
            <T variant="quran" style={{ marginBottom: space(3) }}>
              {tafsir.ayah}
            </T>
            <T variant="body" style={{ lineHeight: 28 }}>
              {tafsir.text}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
              {`${tafsir.surah} · ${num(tafsir.numberInSurah, lang)} · ${tafsir.source}`}
            </T>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space(5), paddingBottom: space(5) },
  headerTop: { alignItems: 'center', justifyContent: 'space-between' },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space(2.5), paddingVertical: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  nextRow: { alignItems: 'flex-start', justifyContent: 'space-between', gap: space(3) },
  nextNameRow: { alignItems: 'flex-end', gap: space(2) },
  countdownRow: { alignItems: 'center', gap: 6, marginTop: space(2) },
  currentBox: { alignItems: 'center', paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.md },
  progressRow: { alignItems: 'center', gap: space(4) },
  streakRow: { alignItems: 'center', gap: 6 },
  flame: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nextAct: { alignItems: 'center', gap: space(3), padding: space(4) },
  nextActIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  adhkarRow: { alignItems: 'center', gap: space(3), padding: space(4) },
  wirdRow: { alignItems: 'center', gap: space(3), padding: space(4) },
  dhikrCard: { alignItems: 'center', paddingVertical: space(8), borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  dhikrMeter: { marginTop: space(4) },
});
