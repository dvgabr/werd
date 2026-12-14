import { CounterReset } from '../../components/CounterReset';
import { counterResetPlan, resetDisplayedCounters } from '../../lib/counter-reset';
import { dayKey } from '../../lib/format';
import { dhikrForDate } from '../../db/repositories';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { useStore } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Bars';
import { Card, PageHeader, SectionHeader } from '../../components/layout';
import { Button, Segmented, SwitchRow } from '../../components/controls';
import { Sheet } from '../../components/Sheet';
import { minTouch, radius, space } from '../../theme';
import { type HisnChapter } from '../../data/hisn';
import { adhkarCards, adhkarCardsProgress, type AdhkarCard } from '../../lib/adhkar-cards';
import { PRAYER_KEYS, lastPrayerKey } from '../../lib/prayer';
import {
  ADHKAR_FONT_MAX,
  ADHKAR_FONT_MIN,
  adhkarLineHeight,
  resolveAdhkarCompletion,
  stepAdhkarFontSize,
} from '../../lib/adhkar';
import { resolveReaderAlign } from '../../lib/reader';
import { buzz } from '../../lib/feedback';
import { useFeedbackSounds } from '../../hooks/useFeedbackSounds';
import { tapCue } from '../../lib/tasbeeh';
import type { PrayerKey, ReaderAlign, TasbeehCompletion } from '../../types';

/** The bundled text is Arabic, so it keeps RTL even when the UI is English. */
const ARABIC = { writingDirection: 'rtl' as const, textAlign: 'right' as const };

/**
 * Reader for one or more Hisn al-Muslim chapters. The same sessions are used by
 * the "all adhkar" chapter screen and the group screens, so counting in either
 * place moves the same progress.
 */
export function HisnReader({
  title,
  subtitle,
  chapters,
  emptyMessage,
  prayerSelector = false,
}: {
  title: string;
  subtitle?: string;
  chapters: HisnChapter[];
  emptyMessage: string;
  /** Post-prayer adhkar: pick the prayer, and the list follows it. */
  prayerSelector?: boolean;
}) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  const date = useStore((s) => s.date);
  const dhikr = useStore((s) => s.dhikr);
  const setDhikrItem = useStore((s) => s.setDhikrItem);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const playSound = useFeedbackSounds();
  const [copied, setCopied] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prayer, setPrayer] = useState<PrayerKey>(() => lastPrayerKey(useStore.getState().settings));
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Card positions relative to the cards container, plus where that container
  // starts, so completing one card can bring the next one into view.
  const cardOffset = useRef<Record<string, number>>({});
  const contentOffset = useRef(0);

  const fontSize = settings.adhkarFontSize;
  const align = resolveReaderAlign(settings.adhkarAlign);
  const completion: TasbeehCompletion = resolveAdhkarCompletion(settings.adhkarCompletion);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  const buzzTap = () => {
    if (settings.adhkarHaptics) buzz('tap');
  };

  const adjustFont = (delta: number) => {
    updateSettings({ adhkarFontSize: stepAdhkarFontSize(fontSize, delta) }).catch(() => {});
  };

  const copyEntry = async (key: string, text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      buzzTap();
      setCopied(key);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied((current) => (current === key ? null : current)), 1600);
    } catch {
      // Clipboard can be blocked by the browser; the card simply stays unchanged.
    }
  };

  const shareEntry = async (chapter: HisnChapter, card: AdhkarCard) => {
    const source = card.reference ? `\n${card.reference}` : '';
    try {
      await Share.share({
        title: chapter.title,
        message: `${card.text}${source}\n\n— ${chapter.title}\n${t('app.name')}`,
      });
      setCopied(null);
    } catch {
      // A dismissed share sheet is not an error.
    }
  };

  const focusNext = (key: string) => {
    setFocused(key);
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => setFocused((current) => (current === key ? null : current)), 1600);
    const offset = cardOffset.current[key];
    if (offset === undefined) return;
    // One frame later the completed card has re-rendered at its final height.
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, contentOffset.current + offset - space(3)),
        animated: true,
      });
    });
  };

  const cardsByChapter = chapters.map((chapter) => ({
    chapter,
    cards: adhkarCards(chapter, prayerSelector ? prayer : undefined),
  }));
  const allCards = cardsByChapter.flatMap(({ chapter, cards }) => cards.map((card) => ({ chapter, card })));

  /** The card after this one, crossing into the next chapter when needed. */
  const nextCard = (key: string): AdhkarCard | null => {
    const at = allCards.findIndex((row) => row.card.key === key);
    return at >= 0 ? allCards[at + 1]?.card ?? null : null;
  };

  const countCard = (card: AdhkarCard) => {
    const current = dhikr[card.key]?.count ?? 0;
    if (current >= card.count) return;
    const nextCount = current + 1;
    const cue = tapCue({
      previous: current,
      next: nextCount,
      target: card.count,
      tapHaptics: settings.adhkarHaptics,
      tapSound: settings.adhkarSound,
      completion,
    });
    if (cue.haptic) buzz(cue.haptic);
    if (cue.sound) playSound(cue.sound).catch(() => {});
    setDhikrItem(card.key, nextCount, card.count);
    if (nextCount >= card.count) {
      const next = nextCard(card.key);
      if (next) focusNext(next.key);
    }
  };

  const keys = allCards.map(({ card }) => card.key);
  const resetPlan = counterResetPlan(date, keys, dhikr);
  const resetGroup = () => resetDisplayedCounters(date, resetPlan, () => {
    const active = useStore.getState().date;
    return active === dayKey() ? active : '';
  }, (row) => setDhikrItem(row.dhikrId, 0, row.target), dhikrForDate);

  const previewFeedback = () => {
    if (completion === 'both' || completion === 'vibrate') buzz('done');
    if (completion === 'both' || completion === 'sound') playSound('complete').catch(() => {});
  };

  const progress = adhkarCardsProgress(cardsByChapter.flatMap(({ cards }) => cards), dhikr);
  const canShrink = fontSize > ADHKAR_FONT_MIN;
  const canGrow = fontSize < ADHKAR_FONT_MAX;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* The title, progress and reading controls stay put while the adhkar scroll. */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top, backgroundColor: colors.bg, borderBottomColor: colors.border },
        ]}
      >
        <PageHeader
          title={title}
          subtitle={subtitle}
          actions={
            <>
              <Pressable
                onPress={() => setSettingsOpen(true)}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.settings')}
              >
                <Icon name="sliders" size={15} color={colors.text} />
              </Pressable>
            </>
          }
        />
        {chapters.length > 0 ? (
          <View style={{ paddingHorizontal: space(4), paddingBottom: space(3), gap: space(2) }}>
            <View style={[styles.progressRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="tiny" color={colors.textFaint}>
                {t('adhkar.progress')}
              </T>
              <T variant="tiny" weight="medium" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                {`${progress.done} / ${progress.total} · ${progress.percent}%`}
              </T>
            </View>
            <Meter percent={progress.percent} height={5} />
            <CounterReset scope="group" disabled={!resetPlan.length || date !== dayKey()} onConfirm={resetGroup} />
          </View>
        ) : null}
        {prayerSelector ? (
          <View style={{ paddingHorizontal: space(4), paddingBottom: space(3), gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>
              {t('adhkar.afterWhichPrayer')}
            </T>
            <Segmented<PrayerKey>
              options={PRAYER_KEYS.map((key) => ({ key, label: t(`prayer.${key}`) }))}
              value={prayer}
              onChange={setPrayer}
            />
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: space(3), paddingBottom: insets.bottom + space(24) }}
        showsVerticalScrollIndicator={false}
      >
        {chapters.length === 0 ? (
          <View style={{ paddingHorizontal: space(4) }}>
            <Card>
              <T variant="small" color={colors.textMuted}>
                {emptyMessage}
              </T>
            </Card>
          </View>
        ) : (
          <View
            style={{ paddingHorizontal: space(4), gap: space(3) }}
            onLayout={(event) => {
              contentOffset.current = event.nativeEvent.layout.y;
            }}
          >
            {cardsByChapter.map(({ chapter, cards }, chapterIndex) => (
              <React.Fragment key={chapter.id}>
                {chapters.length > 1 ? (
                  <T
                    variant="small"
                    weight="semibold"
                    style={[ARABIC, { marginTop: chapterIndex === 0 ? 0 : space(3) }]}
                  >
                    {chapter.title}
                  </T>
                ) : null}
                {cards.map((card, index) => {
                  const key = card.key;
                  const count = Math.min(dhikr[key]?.count ?? 0, card.count);
                  const complete = count >= card.count;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => countCard(card)}
                      onLayout={(event) => {
                        cardOffset.current[key] = event.nativeEvent.layout.y;
                      }}
                      style={({ pressed }) => [
                        styles.card,
                        {
                          backgroundColor: complete ? colors.primarySoft : colors.surface,
                          borderColor: focused === key ? colors.primary : complete ? colors.surfaceAlt : colors.border,
                          borderWidth: 1.5,
                          opacity: pressed ? 0.92 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('counterReset.count')} ${count} / ${card.count}`}
                    >
                      <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        <View style={[styles.num, { backgroundColor: complete ? colors.primary : colors.surfaceAlt }]}>
                          <T variant="tiny" weight="semibold" color={complete ? colors.onPrimary : colors.textMuted}>
                            {String(index + 1)}
                          </T>
                        </View>
                        <View style={[styles.countChip, { backgroundColor: complete ? colors.primary : colors.surfaceAlt }]}>
                          <T
                            variant="tiny"
                            weight="semibold"
                            color={complete ? colors.onPrimary : colors.textMuted}
                            style={{ writingDirection: 'ltr' }}
                          >
                            {`${count} / ${card.count}`}
                          </T>
                        </View>
                        <View style={{ flex: 1 }} />
                        <Pressable
                          onPress={() => copyEntry(key, card.text)}
                          hitSlop={10}
                          style={[styles.action, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                          accessibilityRole="button"
                          accessibilityLabel={t('adhkar.copy')}
                        >
                          <Icon
                            name={copied === key ? 'check' : 'copy'}
                            size={14}
                            color={copied === key ? colors.primary : colors.textMuted}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => shareEntry(chapter, card)}
                          hitSlop={10}
                          style={[styles.action, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                          accessibilityRole="button"
                          accessibilityLabel={t('adhkar.share')}
                        >
                          <Icon name="share" size={14} color={colors.textMuted} />
                        </Pressable>
                      </View>
                      {card.title ? (
                        <T
                          variant="small"
                          weight="semibold"
                          color={colors.primary}
                          style={[ARABIC, { textAlign: align, marginTop: space(3) }]}
                        >
                          {card.title}
                        </T>
                      ) : null}
                      <T
                        variant="dhikr"
                        style={[
                          ARABIC,
                          {
                            textAlign: align,
                            marginTop: card.title ? space(1) : space(3),
                            // The dhikr now wears the Quran face, which sets
                            // smaller than the reading face at the same size.
                            fontSize: Math.round(fontSize * 1.2),
                            lineHeight: adhkarLineHeight(Math.round(fontSize * 1.2)),
                          },
                        ]}
                      >
                        {card.displayText ?? card.text}
                      </T>
                      <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        {card.reference ? (
                          <>
                            <Icon name="info" size={12} color={colors.textFaint} />
                            <T variant="tiny" color={colors.success} style={[ARABIC, { flex: 1 }]}>
                              {card.reference}
                            </T>
                          </>
                        ) : (
                          <View style={{ flex: 1 }} />
                        )}
                        {complete ? <Icon name="check" size={15} color={colors.primary} strokeWidth={2.6} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </React.Fragment>
            ))}
          </View>
        )}
      </ScrollView>

      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('adhkar.settingsTitle')}>
        <View style={{ gap: space(3) }}>
          <SectionHeader title={t('adhkar.readingSection')} />
          <Card>
            <View style={[styles.sizeRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('adhkar.textSize')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('adhkar.textSizeSub')}
                </T>
              </View>
              <Pressable
                onPress={() => adjustFont(-1)}
                disabled={!canShrink}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.smallerText')}
              >
                <Icon name="minus" size={15} color={canShrink ? colors.text : colors.textFaint} />
              </Pressable>
              <View style={[styles.sizeChip, { backgroundColor: colors.surfaceAlt }]}>
                <T variant="tiny" weight="semibold" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                  {String(fontSize)}
                </T>
              </View>
              <Pressable
                onPress={() => adjustFont(1)}
                disabled={!canGrow}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.largerText')}
              >
                <Icon name="plus" size={15} color={canGrow ? colors.text : colors.textFaint} />
              </Pressable>
            </View>
          </Card>

          <Card>
            <View style={{ gap: space(2) }}>
              <T variant="body" weight="medium">
                {t('adhkar.align')}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('adhkar.alignSub')}
              </T>
              <Segmented<ReaderAlign>
                options={[
                  { key: 'right', label: t('adhkar.alignRight') },
                  { key: 'center', label: t('adhkar.alignCenter') },
                  { key: 'left', label: t('adhkar.alignLeft') },
                ]}
                value={align}
                onChange={(v) => updateSettings({ adhkarAlign: v }).catch(() => {})}
              />
            </View>
          </Card>

          <SectionHeader title={t('adhkar.feedbackSection')} />
          <Card>
            <SwitchRow
              label={t('adhkar.haptics')}
              sub={Platform.OS === 'web' ? t('adhkar.hapticsWeb') : t('adhkar.hapticsSub')}
              value={settings.adhkarHaptics}
              onValueChange={(v) => updateSettings({ adhkarHaptics: v }).catch(() => {})}
            />
            <SwitchRow
              label={t('adhkar.sound')}
              sub={t('adhkar.soundSub')}
              value={settings.adhkarSound}
              onValueChange={(v) => updateSettings({ adhkarSound: v }).catch(() => {})}
            />
          </Card>

          <View style={{ gap: space(2) }}>
            <T variant="body" weight="medium">
              {t('adhkar.completion')}
            </T>
            <T variant="tiny" color={colors.textFaint}>
              {t('adhkar.completionSub')}
            </T>
            <Segmented<TasbeehCompletion>
              options={[
                { key: 'both', label: t('adhkar.completionBoth') },
                { key: 'vibrate', label: t('adhkar.completionVibrate') },
                { key: 'sound', label: t('adhkar.completionSound') },
                { key: 'off', label: t('adhkar.completionOff') },
              ]}
              value={completion}
              onChange={(v) => updateSettings({ adhkarCompletion: v }).catch(() => {})}
            />
            <Button label={t('adhkar.tryFeedback')} icon="bell" variant="secondary" onPress={previewFeedback} />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  headerBtn: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  progressRow: { alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space(4) },
  head: { alignItems: 'center', gap: space(2) },
  num: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  countChip: { paddingHorizontal: space(2.5), height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  action: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  foot: { alignItems: 'flex-start', gap: 6, marginTop: space(3) },
  sizeRow: { alignItems: 'center', gap: space(2) },
  sizeChip: {
    minWidth: 34,
    height: 26,
    paddingHorizontal: space(2),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
