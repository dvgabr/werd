import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Bars';
import { Card, PageHeader } from '../../components/layout';
import { radius, space } from '../../theme';
import {
  hisnChaptersProgress,
  hisnEntryKey,
  type HisnChapter,
  type HisnEntry,
} from '../../data/hisn';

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
  const [copied, setCopied] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Card positions relative to the cards container, plus where that container
  // starts, so completing one card can bring the next one into view.
  const cardOffset = useRef<Record<string, number>>({});
  const contentOffset = useRef(0);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  const buzz = () => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  const copyEntry = async (key: string, entry: HisnEntry) => {
    try {
      await Clipboard.setStringAsync(entry.text);
      buzz();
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
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const nextCount = current + 1;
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

  const progress = hisnChaptersProgress(chapters, dhikr);

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + space(2), paddingBottom: space(24) }}
      showsVerticalScrollIndicator={false}
    >
      <PageHeader title={title} subtitle={subtitle} />
      {chapters.length === 0 ? (
        <View style={{ paddingHorizontal: space(4) }}>
          <Card>
            <T variant="small" color={colors.textMuted}>
              {emptyMessage}
            </T>
          </Card>
        </View>
      ) : (
        <>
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
                      <T variant="dhikr" style={[ARABIC, { marginTop: space(3) }]}>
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
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
});
