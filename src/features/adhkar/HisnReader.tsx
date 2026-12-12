import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View, type ScrollViewInstance } from 'react-native';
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
import { radius, space } from '../../theme';
import {
  hisnChaptersProgress,
  hisnEntryKey,
  type HisnChapter,
  type HisnEntry,
} from '../../data/hisn';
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
import type { ReaderAlign, TasbeehCompletion } from '../../types';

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
}: {
  title: string;
  subtitle?: string;
  chapters: HisnChapter[];
  emptyMessage: string;
}) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  const dhikr = useStore((s) => s.dhikr);
  const setDhikrItem = useStore((s) => s.setDhikrItem);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const playSound = useFeedbackSounds();
  const [copied, setCopied] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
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

  const copyEntry = async (key: string, entry: HisnEntry) => {
    try {
      await Clipboard.setStringAsync(entry.text);
      buzzTap();
      setCopied(key);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied((current) => (current === key ? null : current)), 1600);
    } catch {
      // Clipboard can be blocked by the browser; the card simply stays unchanged.
    }
  };

  const shareEntry = async (chapter: HisnChapter, entry: HisnEntry) => {
    const source = entry.reference ? `\n${entry.reference}` : '';
    try {
      await Share.share({
        title: chapter.title,
        message: `${entry.text}${source}\n\n— ${chapter.title}\n${t('app.name')}`,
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

  /** The invocation after this one, crossing into the next chapter when needed. */
  const nextEntry = (chapter: HisnChapter, index: number): { chapter: HisnChapter; index: number } | null => {
    if (index + 1 < chapter.entries.length) return { chapter, index: index + 1 };
    const nextChapter = chapters[chapters.findIndex((item) => item.id === chapter.id) + 1];
    if (nextChapter && nextChapter.entries.length > 0) return { chapter: nextChapter, index: 0 };
    return null;
  };

  const countEntry = (chapter: HisnChapter, index: number, entry: HisnEntry) => {
    const key = hisnEntryKey(chapter, index);
    const current = dhikr[key]?.count ?? 0;
    if (current >= entry.count) return;
    const nextCount = current + 1;
    const cue = tapCue({
      previous: current,
      next: nextCount,
      target: entry.count,
      tapHaptics: settings.adhkarHaptics,
      tapSound: settings.adhkarSound,
      completion,
    });
    if (cue.haptic) buzz(cue.haptic);
    if (cue.sound) playSound(cue.sound).catch(() => {});
    setDhikrItem(key, nextCount, entry.count);
    if (nextCount >= entry.count) {
      const next = nextEntry(chapter, index);
      if (next) focusNext(hisnEntryKey(next.chapter, next.index));
    }
  };

  const resetEntry = (chapter: HisnChapter, index: number, entry: HisnEntry) => {
    const key = hisnEntryKey(chapter, index);
    const doReset = () => setDhikrItem(key, 0, entry.count);
    if (Platform.OS === 'web') {
      doReset();
      return;
    }
    Alert.alert(t('adhkar.reset'), t('adhkar.resetConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.confirm'), onPress: doReset, style: 'destructive' },
    ]);
  };

  const previewFeedback = () => {
    if (completion === 'both' || completion === 'vibrate') buzz('done');
    if (completion === 'both' || completion === 'sound') playSound('complete').catch(() => {});
  };

  const progress = hisnChaptersProgress(chapters, dhikr);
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
                onPress={() => adjustFont(-1)}
                disabled={!canShrink}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.smallerText')}
                accessibilityState={{ disabled: !canShrink }}
              >
                <Icon name="minus" size={15} color={canShrink ? colors.text : colors.textFaint} />
              </Pressable>
              <Pressable
                onPress={() => adjustFont(1)}
                disabled={!canGrow}
                hitSlop={6}
                style={[styles.headerBtn, { borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.largerText')}
                accessibilityState={{ disabled: !canGrow }}
              >
                <Icon name="plus" size={15} color={canGrow ? colors.text : colors.textFaint} />
              </Pressable>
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
            {chapters.map((chapter, chapterIndex) => (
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
                {chapter.entries.map((entry, index) => {
                  const key = hisnEntryKey(chapter, index);
                  const count = Math.min(dhikr[key]?.count ?? 0, entry.count);
                  const complete = count >= entry.count;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => countEntry(chapter, index, entry)}
                      onLongPress={() => resetEntry(chapter, index, entry)}
                      onLayout={(event) => {
                        cardOffset.current[key] = event.nativeEvent.layout.y;
                      }}
                      style={({ pressed }) => [
                        styles.card,
                        {
                          backgroundColor: complete ? colors.primarySoft : colors.surface,
                          borderColor: focused === key ? colors.primary : complete ? 'transparent' : colors.border,
                          borderWidth: focused === key ? 1.5 : StyleSheet.hairlineWidth,
                          opacity: pressed ? 0.92 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('adhkar.count')} ${count} / ${entry.count}`}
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
                            {`${count} / ${entry.count}`}
                          </T>
                        </View>
                        <View style={{ flex: 1 }} />
                        <Pressable
                          onPress={() => copyEntry(key, entry)}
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
                          onPress={() => shareEntry(chapter, entry)}
                          hitSlop={10}
                          style={[styles.action, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                          accessibilityRole="button"
                          accessibilityLabel={t('adhkar.share')}
                        >
                          <Icon name="share" size={14} color={colors.textMuted} />
                        </Pressable>
                      </View>
                      <T
                        variant="dhikr"
                        style={[
                          ARABIC,
                          {
                            textAlign: align,
                            marginTop: space(3),
                            fontSize,
                            lineHeight: adhkarLineHeight(fontSize),
                          },
                        ]}
                      >
                        {entry.text}
                      </T>
                      <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                        {entry.reference ? (
                          <>
                            <Icon name="info" size={12} color={colors.textFaint} />
                            <T variant="tiny" color={colors.success} style={[ARABIC, { flex: 1 }]}>
                              {entry.reference}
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
    width: 32,
    height: 32,
    borderRadius: 10,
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
    width: 30,
    height: 30,
    borderRadius: 15,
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
