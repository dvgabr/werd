import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionHeader } from '../../src/components/layout';
import { ProgressRing } from '../../src/components/ProgressRing';
import { Meter } from '../../src/components/Bars';
import { Sheet } from '../../src/components/Sheet';
import { Button, Stepper } from '../../src/components/controls';
import { AppDrawer } from '../../src/components/AppDrawer';
import { PrayerRow } from '../../src/features/prayers/PrayerRow';
import { PrayerSheet } from '../../src/features/prayers/PrayerSheet';
import { minTouch, radius, space } from '../../src/theme';
import { clock, countdownClock, dayKey, ltr, num, percentLabel } from '../../src/lib/format';
import { gregorianLabel, hijriLabel, weekdayName } from '../../src/lib/hijri';
import { currentPrayer, currentPrayerEnd, nextPrayer, scheduleFor } from '../../src/lib/prayer';
import { kahfPhase, KAHF_SURAH } from '../../src/lib/kahf';
import { buildDayItems, completedCount, currentStreak, dayPercent, optionalPercent, prayersDue } from '../../src/lib/report';
import { fastingKind, FASTING_LABELS } from '../../src/lib/fasting';
import { useRangeStats } from '../../src/hooks/useRangeStats';
import { useHomePool } from '../../src/content/home-pool';
import { markRead } from '../../src/lib/hadith-progress';
import { NAWAWI_EDITION } from '../../src/content/nawawi';
import { surahLabel } from '../../src/content';
import { hisnGroupChapters } from '../../src/data/hisn';
import { adhkarChaptersProgress, adhkarSessionsByCard } from '../../src/lib/adhkar-cards';
import { tasbeehPhrases } from '../../src/lib/tasbeeh';
import type { PrayerKey } from '../../src/types';

export default function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();

  const settings = useStore((s) => s.settings);
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const prayers = useStore((s) => s.prayers);
  const dhikrSessions = useStore((s) => s.dhikr);
  const customDhikr = useStore((s) => s.customDhikr);
  const setActivityValue = useStore((s) => s.setActivityValue);
  const toggleActivity = useStore((s) => s.toggleActivity);
  const setTasbeehCount = useStore((s) => s.setTasbeehCount);
  const updateSettings = useStore((s) => s.updateSettings);

  const [now, setNow] = useState(new Date());
  // The page only needs to refresh twice a minute; the countdown ticks by the second.
  const [tick, setTick] = useState(() => new Date());
  const [prayerSheet, setPrayerSheet] = useState<PrayerKey | null>(null);
  const markHadithRead = useStore((s) => s.markHadithRead);
  const markTafsirRead = useStore((s) => s.markTafsirRead);
  const hadithReads = useStore((s) => s.hadithReads);
  const tafsirReads = useStore((s) => s.tafsirReads);
  const todayKeyValue = useStore((s) => s.date);
  const [contentSheet, setContentSheet] = useState<null | 'hadith' | 'tafsir'>(null);
  const [drawer, setDrawer] = useState(false);
  const [copiedContent, setCopiedContent] = useState<null | 'hadith' | 'tafsir'>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { width: screenWidth } = useWindowDimensions();
  const edgeTouch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const pageTimer = setInterval(() => setNow(new Date()), 30000);
    const clockTimer = setInterval(() => setTick(new Date()), 1000);
    return () => {
      clearInterval(pageTimer);
      clearInterval(clockTimer);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const stats = useRangeStats(30);
  const todayKey = dayKey(now);
  const times = useMemo(() => scheduleFor(now, settings), [now, settings]);
  const next = useMemo(() => nextPrayer(settings, tick), [settings, tick]);
  const current = useMemo(() => currentPrayer(settings, tick), [settings, tick]);
  const currentEnd = useMemo(() => currentPrayerEnd(settings, tick), [settings, tick]);
  const todayHijri = useMemo(() => hijriLabel(now, lang, settings.hijriOffset), [now, lang, settings.hijriOffset]);
  // «ليلة الجمعة» and Friday itself, between the two Maghribs. Hidden every other day.
  const kahfNow = useMemo(() => kahfPhase(settings, now), [settings, now]);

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
  const prayerToLog = [...due].reverse().find((key) => !prayers[key] || prayers[key]?.status === 'none');
  const nextActivity = items.find((i) => i.kind === 'activity' && i.percent < 100 && i.target > 0);
  // Minutes and seconds together, with hours only when they exist.
  const remainingClock = countdownClock(next.at.getTime() - tick.getTime());

  const quran = activities.find((a) => a.key === 'quran_wird');
  const dhikr = activities.find((a) => a.key === 'dhikr');
  const fasting = activities.find((a) => a.key === 'fasting');
  const fastKind = fastingKind(now, settings.hijriOffset);
  // The day before a voluntary fast, so he can decide tonight.
  const tomorrowFast = fastingKind(new Date(now.getTime() + 86400000), settings.hijriOffset);

  const dayIndex = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
  // Today's texts come from whatever is downloaded: any hadith book, any tafsir
  // source. The card fills in when the pool has read them.
  const pool = useHomePool(dayIndex);
  const hadith = pool.hadith;
  const tafsir = pool.tafsir;

  // The same text is copied and shared, with the source under it. Sharing adds
  // the app name so a forwarded message says where it came from.
  const contentMessage = (withApp: boolean) => {
    if (contentSheet === 'hadith' && hadith) {
      return [hadith.text, `— ${hadith.source}`, ...(withApp ? [t('app.name')] : [])].join('\n\n');
    }
    if (contentSheet === 'tafsir' && tafsir) {
      return [
        tafsir.ayahText,
        tafsir.text,
        `— ${surahLabel(tafsir.surah)} · ${num(tafsir.ayah, lang)} · ${tafsir.sourceName}`,
        ...(withApp ? [t('app.name')] : []),
      ].join('\n\n');
    }
    return '';
  };

  // The mark is read back from the stored reads, not held in local state, so it
  // still says «قرأته» after the sheet is closed and reopened, and after a
  // restart. It also guards the tap: the same hadith marked twice would count
  // twice in the day's total.
  const readToday = (kind: 'hadith' | 'tafsir'): boolean => {
    if (kind === 'hadith') {
      if (!hadith) return false;
      // The Nawawi book records reads as reads; every other book records what he
      // has opened, which is the same thing the book reader writes.
      if (hadith.editionId === NAWAWI_EDITION) {
        return hadithReads.some((r) => r.hadithId === hadith.id && r.readAt.slice(0, 10) === todayKeyValue);
      }
      return Boolean(settings.hadithReading[hadith.editionId]?.opened.includes(hadith.number));
    }
    return !!tafsir && tafsirReads.some((r) => r.tafsirId === tafsir.id && r.readAt.slice(0, 10) === todayKeyValue);
  };
  const markedContent = contentSheet && readToday(contentSheet) ? contentSheet : null;

  // A second tap can land before the store has reloaded the reads, so the tap
  // that is in flight is remembered here as well: the same hadith never counts
  // twice in one day.
  const marking = useRef<null | string>(null);

  const markContentRead = () => {
    if (!contentSheet || readToday(contentSheet)) return;
    const key = `${contentSheet}:${contentSheet === 'hadith' ? hadith?.id : tafsir?.id}`;
    if (marking.current === key) return;
    marking.current = key;
    const write =
      contentSheet === 'hadith' && hadith
        ? hadith.editionId === NAWAWI_EDITION
          ? markHadithRead(hadith.id)
          : updateSettings({
              hadithReading: {
                ...settings.hadithReading,
                [hadith.editionId]: markRead(
                  settings.hadithReading[hadith.editionId],
                  hadith.chapterIndex,
                  hadith.rowIndex,
                  hadith.number,
                ),
              },
            })
        : contentSheet === 'tafsir' && tafsir
          ? markTafsirRead(tafsir.id)
          : null;
    if (write) {
      void write.catch(() => {}).finally(() => {
        if (marking.current === key) marking.current = null;
      });
    } else {
      marking.current = null;
    }
  };

  const copyContent = async () => {
    const kind = contentSheet;
    const message = contentMessage(false);
    if (!kind || !message) return;
    try {
      await Clipboard.setStringAsync(message);
      if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
      setCopiedContent(kind);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedContent((current) => (current === kind ? null : current)), 1600);
    } catch {
      // Clipboard access can be blocked by the browser; leave the sheet as is.
    }
  };

  const shareContent = async () => {
    const kind = contentSheet;
    const message = contentMessage(true);
    if (!kind || !message) return;
    try {
      await Share.share({
        title: kind === 'hadith' ? t('today.hadith') : t('today.tafsir'),
        message,
      });
      setCopiedContent(null);
    } catch {
      // A dismissed share sheet is not an error.
    }
  };

  const bump = (fn: () => void) => {
    if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
    fn();
  };

  // The card reads the same phrase list the tasbeeh screen offers, starting on
  // the phrase that screen last used.
  const phrases = useMemo(() => tasbeehPhrases(customDhikr), [customDhikr]);
  const dhikrItem = phrases.find((p) => p.id === settings.lastTasbeehId) ?? phrases[0];
  const dhikrSession = dhikrItem ? dhikrSessions[`tasbeeh_${dhikrItem.id}`] : undefined;
  const dhikrCount = dhikrSession?.count ?? 0;
  const dhikrTarget = dhikrSession?.target ?? dhikrItem?.target ?? 33;

  const shuffleDhikr = () => {
    if (phrases.length < 2) return;
    const others = phrases.filter((p) => p.id !== dhikrItem?.id);
    const nextPhrase = others[Math.floor(Math.random() * others.length)];
    if (!nextPhrase) return;
    // The remembered phrase is shared with the tasbeeh screen.
    bump(() => updateSettings({ lastTasbeehId: nextPhrase.id }).catch(() => {}));
  };

  const countDhikr = () => {
    if (!dhikrItem) return;
    bump(() => {
      setTasbeehCount(dhikrItem.id, dhikrCount + 1, dhikrTarget).catch(() => {});
    });
  };

  // Progress comes from the same cards the adhkar screens write, so a dhikr said
  // after any prayer counts here instead of leaving the row at zero.
  const adhkarSessions = adhkarSessionsByCard(dhikrSessions);
  const morningProgress = adhkarChaptersProgress(hisnGroupChapters('morning'), adhkarSessions);
  const eveningProgress = adhkarChaptersProgress(hisnGroupChapters('evening'), adhkarSessions);
  const afterProgress = adhkarChaptersProgress(hisnGroupChapters('after'), adhkarSessions);

  // A drag inwards from the drawer's edge opens it, like the drawer's own drag
  // closes it. Touch events are used rather than the responder system so the
  // swipe also works on the web build; vertical drags are left to the scroll.
  const SWIPE_EDGE = 36;
  const SWIPE_MIN = 56;
  const onTouchStart = (event: { nativeEvent?: { touches?: readonly { pageX: number; pageY: number }[]; pageX?: number; pageY?: number } }) => {
    const point = event.nativeEvent?.touches?.[0];
    const x = point ? point.pageX : event.nativeEvent?.pageX;
    const y = point ? point.pageY : event.nativeEvent?.pageY;
    edgeTouch.current = typeof x === 'number' ? { x, y: typeof y === 'number' ? y : 0 } : null;
  };
  const onTouchEnd = (event: { nativeEvent?: { changedTouches?: readonly { pageX: number; pageY: number }[]; pageX?: number; pageY?: number } }) => {
    const start = edgeTouch.current;
    edgeTouch.current = null;
    if (!start || drawer) return;
    const point = event.nativeEvent?.changedTouches?.[0];
    const x = point ? point.pageX : event.nativeEvent?.pageX;
    const y = point ? point.pageY : event.nativeEvent?.pageY;
    if (typeof x !== 'number') return;
    const dx = x - start.x;
    const dy = typeof y === 'number' ? y - start.y : 0;
    if (Math.abs(dx) < Math.abs(dy) * 1.2) return;
    const fromEdge = rtl ? start.x >= screenWidth - SWIPE_EDGE : start.x <= SWIPE_EDGE;
    const inwards = rtl ? dx <= -SWIPE_MIN : dx >= SWIPE_MIN;
    if (fromEdge && inwards) setDrawer(true);
  };

  return (
    <View style={{ flex: 1 }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
    <Screen>
      <View style={styles.header}>
        <View style={[styles.headerTop, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1 }}>
            <T variant="small" color={colors.textMuted}>{t('today.greeting')} {settings.firstName || ""}</T>
            <T variant="h1">{todayHijri}</T>
            <T variant="small" color={colors.textMuted}>{`${weekdayName(now, lang)} · ${gregorianLabel(now, lang)}`}</T>
          </View>
          <Pressable onPress={() => router.push('/settings/location')} accessibilityRole="button"
            accessibilityLabel={`${t('profile.location')}، ${settings.city}`}
            style={[styles.city, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Icon name="location" size={16} color={colors.primary} />
            <T variant="small" color={colors.textMuted}>{settings.city}</T>
          </Pressable>
          <Pressable onPress={() => setDrawer(true)} accessibilityRole="button" accessibilityLabel={t('drawer.open')}
            style={[styles.menuBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Icon name="menu" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        {/* <View style={[styles.hero, { backgroundColor: colors.hero }]}>
          <View pointerEvents="none" accessible={false} style={[styles.heroArch, { borderColor: colors.heroRule, [rtl ? 'left' : 'right']: -space(2) }]} />
          <View pointerEvents="none" accessible={false} style={[styles.heroArch, styles.heroArchInner, { borderColor: colors.heroRule, [rtl ? 'left' : 'right']: space(2) }]} />
          <T variant="small" weight="semibold" color={colors.heroMuted}>{t('today.next')}</T>
          <T variant="display" color={colors.heroInk}>{t(`prayer.${next.key}`)}</T>
          <T variant="h2" color={colors.heroInk} weight="semibold" style={{ fontFamily: 'PlexSemiBold' }}>{clock(next.at, lang)}</T>
          <View style={[styles.countdownRow, { flexDirection: rtl ? 'row-reverse' : 'row', borderTopColor: colors.heroRule }]}>
            <Icon name="clock" size={16} color={colors.heroMuted} />
            <T variant="small" color={colors.heroMuted}>{t('today.remaining')}</T>
            <T variant="small" weight="semibold" color={colors.heroInk} style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}>{remainingClock}</T>
          </View>
          {current && currentEnd && currentEnd.getDate() === now.getDate() ?
            <T variant="small" color={colors.heroMuted}>{`${t(`prayer.${current}`)} · ${t('today.until')} ${clock(currentEnd, lang)}`}</T> : null}
        </View>
        <View style={{ gap: space(2) }}>
          <Button label={prayerToLog ? t('ux.logPrayer', { prayer: t(`prayer.${prayerToLog}`) }) : t('ux.openPrayers')} icon="mosque"
            onPress={() => prayerToLog ? setPrayerSheet(prayerToLog) : router.push('/prayers')} />
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
            <Button label={t('today.adhkar')} icon="sun" variant="secondary" onPress={() => router.navigate('/adhkar')} style={styles.quickLink} />
            <Button label={t('ux.quran')} icon="book" variant="secondary" onPress={() => router.push('/quran')} style={styles.quickLink} />
            <Button label={t('tasbeeh.title')} icon="beads" variant="secondary" onPress={() => router.push('/tasbeeh')} style={styles.quickLink} />
          </View>
        </View>
         */}

<View style={[styles.hero, { backgroundColor: colors.hero }]}>
  {/* decorative arches (unchanged) */}
  <View pointerEvents="none" accessible={false} style={[styles.heroArch, { borderColor: colors.heroRule, [rtl ? 'left' : 'right']: -space(2) }]} />
  <View pointerEvents="none" accessible={false} style={[styles.heroArch, styles.heroArchInner, { borderColor: colors.heroRule, [rtl ? 'left' : 'right']: space(2) }]} />

  <T variant="small" weight="semibold" color={colors.heroMuted} style={styles.heroLabel}>
    {t('today.next')}
  </T>

  {/* name + time */}
  <View style={[styles.heroMain, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
    <T variant="display" color={colors.heroInk} numberOfLines={1} style={styles.heroName}>
      {t(`prayer.${next.key}`)}
    </T>
    <T variant="h2" color={colors.heroInk} style={{ fontFamily: 'PlexSemiBold', fontVariant: ['tabular-nums'] }}>
      {clock(next.at, lang)}
    </T>
  </View>

  {/* countdown */}
  <View
    accessible
    accessibilityLabel={`${t('today.remaining')} ${remainingClock}`}
    style={[styles.countdownRow, { flexDirection: rtl ? 'row-reverse' : 'row', borderTopColor: colors.heroRule }]}>
    <Icon name="clock" size={16} color={colors.heroMuted} />
    <T variant="small" color={colors.heroMuted} style={{ flex: 1 }}>{t('today.remaining')}</T>
    <T variant="h2" weight="semibold" color={colors.heroInk}
       style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}>
      {remainingClock}
    </T>
  </View>

  {current && currentEnd && currentEnd.getDate() === now.getDate() ? (
    <T variant="small" color={colors.heroMuted}>
      {`${t(`prayer.${current}`)} · ${t('today.until')} ${clock(currentEnd, lang)}`}
    </T>
  ) : null}
</View>

<View style={{ gap: space(2) }}>
  <Button
    label={prayerToLog ? t('ux.logPrayer', { prayer: t(`prayer.${prayerToLog}`) }) : t('ux.openPrayers')}
    icon="mosque"
    onPress={() => (prayerToLog ? setPrayerSheet(prayerToLog) : router.push('/prayers'))}
  />

</View>

{kahfNow ? (
  <Pressable
    onPress={() => router.push(`/tafsir/surah/${KAHF_SURAH}`)}
    accessibilityRole="button"
    accessibilityLabel={t('kahf.open')}
    style={[styles.kahfCard, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
  >
    <View style={[styles.kahfRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <View style={[styles.kahfIcon, { backgroundColor: colors.primary }]}>
        <Icon name="moon" size={18} color={colors.onPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="body" weight="semibold">{t('kahf.title')}</T>
        <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>
          {t(kahfNow === 'friday' ? 'kahf.bodyFriday' : 'kahf.bodyNight')}
        </T>
      </View>
      <Icon name="chevron" size={16} color={colors.primary} />
    </View>
  </Pressable>
) : null}

        <View>
          <SectionHeader title={t('today.prayers')} action={t('prayer.monthView')} onAction={() => router.push('/prayers')} />
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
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
          </View>
        </View>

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
                  accessibilityRole="button" accessibilityLabel={t('common.done')}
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
                  {`${num(morningProgress.done, lang)} ${t('common.of')} ${num(morningProgress.total, lang)}`}
                </T>
              </View>
              <Meter percent={morningProgress.percent} height={5} />
            </Pressable>
                 <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
            <Pressable
              onPress={() => router.push('/adhkar/evening')}
              style={[styles.adhkarRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
            >
              <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="sun" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('adhkar.evening')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {`${num(eveningProgress.done, lang)} ${t('common.of')} ${num(eveningProgress.total, lang)}`}
                </T>
              </View>
              <Meter percent={eveningProgress.percent} height={5} />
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
                  {`${num(afterProgress.done, lang)} ${t('common.of')} ${num(afterProgress.total, lang)}`}
                </T>
              </View>
              <Meter percent={afterProgress.percent} height={5} />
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
                  {tafsir ? `${surahLabel(tafsir.surah)} · ${num(tafsir.ayah, lang)}` : ''}
                </T>
              </View>
              <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
            </Pressable>
          </Card>
        </View>

        {dhikr && dhikrItem ? (
          <View>
            <SectionHeader title={t('today.dhikr')} />
            <View>
              <Pressable
                onPress={countDhikr}
                style={[styles.dhikrCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('today.dhikr')}
              >
                {/* The dhikr sizes itself: no fixed line height, so a phone whose
                    font scale is turned up does not clip the glyphs inside a 28px
                    line box. The multiplier keeps a very long dhikr readable
                    without letting the card take over the screen. */}
                <T
                  variant="body"
                  weight="medium"
                  color={colors.text}
                  maxFontSizeMultiplier={2}
                  style={{ fontSize: 16, lineHeight: 30, textAlign: 'center', width: '100%', flexShrink: 1, paddingHorizontal: space(12), }}
                >
                  {dhikrItem.title}
                </T>
                <T variant="h2" weight="semibold" color={colors.primary} style={{ marginTop: space(3), writingDirection: 'ltr', alignSelf: 'center' }}>
                  {`${num(dhikrCount, lang)} / ${num(dhikrTarget, lang)}`}
                </T>
                <View style={[styles.dhikrMeter, { width: '70%', alignSelf: 'center' }]}>
                  <Meter percent={(dhikrCount / Math.max(1, dhikrTarget)) * 100} />
                </View>
              </Pressable>
              <Pressable
                onPress={shuffleDhikr}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('today.anotherDhikr')}
                style={[
                  styles.shuffleBtn,
                  { top: space(3), [rtl ? 'left' : 'right']: space(3), borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <Icon name="shuffle" size={15} color={colors.primary} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {tomorrowFast !== 'none' ? (
          <Pressable
            onPress={() => router.push('/fasting')}
            accessibilityRole="button"
            accessibilityLabel={t('today.fastTomorrow')}
          >
            <Card>
              <View style={[styles.tomorrowFast, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.nextActIcon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="moon" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="small" weight="semibold">
                    {t('today.fastTomorrow')}
                  </T>
                  <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>
                    {lang === 'ar' ? FASTING_LABELS[tomorrowFast].ar : FASTING_LABELS[tomorrowFast].en}
                  </T>
                </View>
                <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
              </View>
            </Card>
          </Pressable>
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

      <Sheet
        open={contentSheet !== null}
        onClose={() => {
          setContentSheet(null);
          setCopiedContent(null);
        }}
        title={contentSheet === 'hadith' ? t('today.hadith') : t('today.tafsir')}
        footer={
          contentSheet ? (
            <View style={[styles.contentActions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Pressable
                onPress={copyContent}
                style={[
                  styles.contentAction,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    flexDirection: rtl ? 'row-reverse' : 'row',
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.copy')}
              >
                <Icon
                  name={copiedContent === contentSheet ? 'check' : 'copy'}
                  size={15}
                  color={copiedContent === contentSheet ? colors.primary : colors.textMuted}
                />
                <T variant="small" weight="medium" color={copiedContent === contentSheet ? colors.primary : colors.text}>
                  {t('adhkar.copy')}
                </T>
              </Pressable>
              <Pressable
                onPress={markContentRead}
                style={[
                  styles.contentAction,
                  {
                    borderColor: markedContent === contentSheet ? colors.primary : colors.border,
                    backgroundColor: markedContent === contentSheet ? colors.primarySoft : colors.surfaceAlt,
                    flexDirection: rtl ? 'row-reverse' : 'row',
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('today.markRead')}
              >
                <Icon
                  name="check"
                  size={15}
                  color={markedContent === contentSheet ? colors.primary : colors.textMuted}
                />
                <T
                  variant="small"
                  weight="medium"
                  color={markedContent === contentSheet ? colors.primary : colors.text}
                >
                  {t('today.markRead')}
                </T>
              </Pressable>
              <Pressable
                onPress={shareContent}
                style={[
                  styles.contentAction,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    flexDirection: rtl ? 'row-reverse' : 'row',
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.share')}
              >
                <Icon name="share" size={15} color={colors.textMuted} />
                <T variant="small" weight="medium" color={colors.text}>
                  {t('adhkar.share')}
                </T>
              </Pressable>
            </View>
          ) : undefined
        }
      >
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
              {tafsir.ayahText}
            </T>
            <T variant="body" style={{ lineHeight: 28 }}>
              {tafsir.text}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>
              {`${surahLabel(tafsir.surah)} · ${num(tafsir.ayah, lang)} · ${tafsir.sourceName}`}
            </T>
          </View>
        ) : null}
      </Sheet>
    </Screen>
    <AppDrawer open={drawer} onClose={() => setDrawer(false)} />
    </View>
  );
}

const hereoStyles = StyleSheet.create({
  hero: {
    borderRadius: space(3),
    padding: space(3),
    gap: space(1.5),
    overflow: 'hidden',          // clips the arches at the card edge
  },
  heroLabel: {
    letterSpacing: 0.4,
  },
  heroMain: {
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space(2),
  },
  heroName: {
    flexShrink: 1,               // long names never push the time off the card
  },
  countdownRow: {
    alignItems: 'center',
    gap: space(1),
    marginTop: space(1),
    paddingTop: space(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heroArch: {
    position: 'absolute',
    top: -space(4),
    width: 150,
    height: 210,
    borderWidth: 1,
    borderTopLeftRadius: 75,     // arch shape
    borderTopRightRadius: 75,
    opacity: 0.55,
  },
  heroArchInner: {
    width: 110,
    height: 170,
    top: -space(2),
    borderTopLeftRadius: 55,
    borderTopRightRadius: 55,
    opacity: 0.35,
  },
  quickLink: {
    flex: 1,                     // three equal columns
    minHeight: space(9),
    paddingHorizontal: space(1),
  },
});

const styles = StyleSheet.create({
  tomorrowFast: { alignItems: 'center', gap: space(3) },
  // quickLink: { flex: 1, paddingHorizontal: space(1), gap: space(1) },
  header: { paddingHorizontal: space(4), paddingBottom: space(4) },
  headerTop: { alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  menuBtn: { width: minTouch, height: minTouch, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space(2.5), minHeight: minTouch, paddingVertical: space(1), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  // hero: { overflow: 'hidden', borderRadius: radius.xl, padding: space(5), gap: space(1) },
  // heroArch: { position: 'absolute', width: 130, height: 205, top: 22, borderTopLeftRadius: 70, borderTopRightRadius: 70, borderWidth: 1 },
  // heroArchInner: { width: 98, top: 36 },
  // countdownRow: { alignItems: 'center', gap: space(2), marginTop: space(2), paddingTop: space(2), borderTopWidth: StyleSheet.hairlineWidth },
  progressRow: { alignItems: 'center', gap: space(4) },
  streakRow: { alignItems: 'center', gap: 6 },
  flame: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nextAct: { alignItems: 'center', gap: space(3), padding: space(4) },
  nextActIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickBtn: { width: minTouch, height: minTouch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  adhkarRow: { alignItems: 'center', gap: space(3), padding: space(4) },
  wirdRow: { alignItems: 'center', gap: space(3), padding: space(4) },
  dhikrCard: { alignItems: 'stretch', paddingVertical: space(5), paddingHorizontal: space(3), borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  shuffleBtn: { position: 'absolute', width: minTouch, height: minTouch, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dhikrMeter: { marginTop: space(4) },
  contentActions: { gap: space(3) },
  contentAction: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', gap: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  kahfCard: { marginHorizontal: space(4), padding: space(3), borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  kahfRow: { alignItems: 'center', gap: space(3) },
  kahfIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  ...hereoStyles,
});
