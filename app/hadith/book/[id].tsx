import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Card, PageHeader, Screen } from '../../../src/components/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReaderTextControls, useReaderText } from '../../../src/components/ReaderTextControls';
import { minTouch, radius, space } from '../../../src/theme';
import { num } from '../../../src/lib/format';
import { libraryItem } from '../../../src/data/library';
import { loadHadithEdition, type HadithEdition } from '../../../src/lib/hadith-data';
import { chaptersOf, clampPosition, markRead, readingPercent, type HadithPosition } from '../../../src/lib/hadith-progress';
import { useStore } from '../../../src/store';

/**
 * A hadith book, in his shape: the book opens on its chapters, a chapter opens
 * one hadith at a time with next and previous, and the search still runs over
 * the whole book. Progress is what he has actually opened, and the position is
 * stored so the book reopens where he stopped.
 */
export default function HadithBookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  // The pager is pinned to the bottom of the screen, so it has to clear the
  // system navigation bar: without the inset the arrows sit under it on Android
  // and cannot be tapped at all.
  const insets = useSafeAreaInsets();
  const reading = useReaderText();
  const stored = useStore((s) => (id ? s.settings.hadithReading[id] : undefined));
  const update = useStore((s) => s.updateSettings);

  const [book, setBook] = useState<HadithEdition | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState(0);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const loaded = id ? await loadHadithEdition(id) : null;
      if (!alive) return;
      setBook(loaded);
      setState(loaded ? 'ready' : 'missing');
      if (loaded && stored) {
        const at = clampPosition(stored, chaptersOf(loaded));
        setSection(at.section);
        setIndex(at.index);
      }
    })();
    return () => {
      alive = false;
    };
    // The stored position is read once, when the book arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const chapters = useMemo(() => (book ? chaptersOf(book) : []), [book]);
  const rows = chapters[section]?.rows ?? [];
  const current = rows[index];
  const percent = readingPercent(book, stored);

  const save = useCallback(
    (nextSection: number, nextIndex: number, number?: number) => {
      if (!id) return;
      const base: HadithPosition = useStore.getState().settings.hadithReading[id] ?? { opened: [], section: 0, index: 0 };
      const position = number === undefined ? { ...base, section: nextSection, index: nextIndex } : markRead(base, nextSection, nextIndex, number);
      void update({ hadithReading: { ...useStore.getState().settings.hadithReading, [id]: position } });
    },
    [id, update],
  );

  const openAt = useCallback((nextSection: number, nextIndex: number) => {
    const row = chapters[nextSection]?.rows[nextIndex];
    setSection(nextSection);
    setIndex(nextIndex);
    setOpen(true);
    save(nextSection, nextIndex, row?.number);
  }, [chapters, save]);

  // The swipe tip is shown once, until he swipes or taps it away, and then it is
  // remembered as seen so the reader stays clean.
  const swipeHint = useStore((s) => s.settings.hadithSwipeHint);
  const dismissHint = useCallback(() => {
    if (useStore.getState().settings.hadithSwipeHint) void update({ hadithSwipeHint: false });
  }, [update]);

  const move = useCallback((delta: -1 | 1) => {
    dismissHint();
    let nextSection = section;
    let nextIndex = index + delta;
    if (nextIndex < 0) {
      nextSection -= 1;
      if (nextSection < 0) return;
      nextIndex = (chapters[nextSection]?.rows.length ?? 1) - 1;
    } else if (nextIndex >= rows.length) {
      nextSection += 1;
      if (nextSection >= chapters.length) return;
      nextIndex = 0;
    }
    openAt(nextSection, nextIndex);
  }, [chapters, dismissHint, index, openAt, rows.length, section]);

  const results = useMemo(() => {
    const needle = query.trim();
    if (!book || !needle) return [];
    const found: { section: number; index: number; number: number; text: string; chapter: string }[] = [];
    chapters.forEach((chapter, sectionIndex) => {
      chapter.rows.forEach((row, rowIndex) => {
        if (row.text.includes(needle) || chapter.name.includes(needle)) {
          found.push({ section: sectionIndex, index: rowIndex, number: row.number, text: row.text, chapter: chapter.name });
        }
      });
    });
    return found.slice(0, 60);
  }, [book, chapters, query]);

  const title = (id && libraryItem(id)?.title) || book?.name || '';
  const subtitle =
    state === 'ready' && book ? `${num(book.hadiths.length, lang)} ${t('hadithReader.count')} · ${num(percent, lang)}%` : undefined;

  // The copied text carries the reference, so a hadith pasted somewhere else
  // still says which book and which hadith it is.
  const shareText = () => {
    if (!current) return '';
    const chapterName = chapters[section]?.name ?? '';
    return [
      current.text,
      `— ${title}${chapterName ? ` · ${chapterName}` : ''} · ${t('hadithReader.number')} ${num(current.number, lang)}`,
    ].join('\n\n');
  };
  const copyHadith = () => {
    void Clipboard.setStringAsync(shareText()).catch(() => {});
  };
  const shareHadith = () => {
    void Share.share({ title, message: shareText() }).catch(() => {});
  };

  const canPrev = section > 0 || index > 0;
  const canNext = section < chapters.length - 1 || index < rows.length - 1;

  // Swiping moves through the book the same way the buttons do: a swipe to the
  // left brings the next hadith (the direction Arabic reads), a swipe to the
  // right goes back. Vertical drags are left alone so a long hadith still scrolls.
  const moveRef = useRef<(delta: -1 | 1) => void>(() => {});
  useEffect(() => {
    moveRef.current = move;
  }, [move]);
  // Swipe through touch events on the wrapper, not the core responder and not a
  // gesture library: on the web build neither of those ever saw the drag (measured
  // with real touch events), while plain touch handlers do. A left swipe brings the
  // next hadith, the direction Arabic reads; a right swipe goes back.
  const touchX = useRef<number | null>(null);
  const onTouchStart = (event: { nativeEvent?: { touches?: readonly { pageX: number }[]; pageX?: number } }) => {
    const point = event.nativeEvent?.touches?.[0];
    touchX.current = point ? point.pageX : (event.nativeEvent?.pageX ?? null);
  };
  const onTouchEnd = (event: { nativeEvent?: { changedTouches?: readonly { pageX: number }[]; pageX?: number } }) => {
    const start = touchX.current;
    touchX.current = null;
    const point = event.nativeEvent?.changedTouches?.[0];
    const end = point ? point.pageX : (event.nativeEvent?.pageX ?? null);
    if (start === null || end === null || end === undefined) return;
    const dx = end - start;
    // Right is the previous hadith and left is the next one, the way Arabic
    // pages turn. At either end of the book the swipe does nothing rather than
    // jumping to the other end.
    if (dx <= -50) {
      if (!canNext) return;
      dismissHint();
      move(1);
    } else if (dx >= 50) {
      if (!canPrev) return;
      dismissHint();
      move(-1);
    }
  };

  return (
    <Screen scroll={false}>
      <PageHeader
        title={title}
        subtitle={subtitle}
        onBack={open ? () => setOpen(false) : undefined}
        actions={<ReaderTextControls preview={current?.text} />}
      />

      {state === 'missing' ? (
        <View style={{ paddingHorizontal: space(4) }}>
          <Card>
            <T variant="small" weight="semibold">{t('hadithReader.missingTitle')}</T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>{t('hadithReader.missingBody')}</T>
          </Card>
        </View>
      ) : null}

      {state === 'ready' && book ? (
        open && current ? (
          <View style={{ flex: 1 }}>
            <View style={{ flex: 1, paddingHorizontal: space(4) }}>
              <View style={styles.positionRow}>
                <T variant="small" weight="semibold" color={colors.primary}>
                  {chapters[section]?.name || `${t('hadithReader.untitledChapter')} ${num(section + 1, lang)}`}
                </T>
                {swipeHint ? (
                  <Pressable
                    onPress={dismissHint}
                    accessibilityRole="button"
                    accessibilityLabel={t('hadithReader.swipeHint')}
                    style={{ marginTop: space(1) }}
                  >
                    <T variant="tiny" color={colors.textFaint} align="center">{t('hadithReader.swipeHint')}</T>
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flex: 1 }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space(4) }}>
                <Card>
                  <T
                    variant="dhikr"
                    style={{ fontSize: reading.size, lineHeight: reading.lineHeight, textAlign: reading.textAlign }}
                  >
                    {current.text}
                  </T>
                  <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                      {`${t('hadithReader.number')} ${num(current.number, lang)}`}
                    </T>
                    <Pressable
                      onPress={copyHadith}
                      hitSlop={10}
                      style={[styles.action, { borderColor: colors.border }]}
                      accessibilityRole="button"
                      accessibilityLabel={t('hadithReader.copy')}
                    >
                      <Icon name="copy" size={14} color={colors.textMuted} />
                    </Pressable>
                    <Pressable
                      onPress={shareHadith}
                      hitSlop={10}
                      style={[styles.action, { borderColor: colors.border }]}
                      accessibilityRole="button"
                      accessibilityLabel={t('hadithReader.share')}
                    >
                      <Icon name="share" size={14} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </Card>
              </ScrollView>
              </View>
            </View>
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.bg, paddingBottom: insets.bottom + space(2) }}>
              <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr', alignSelf: 'center', marginTop: space(2) }}>
                {`${num(index + 1, lang)} / ${num(rows.length, lang)}`}
              </T>
              <View style={[styles.pager, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Pressable
                  onPress={() => move(-1)}
                  disabled={!canPrev}
                  accessibilityRole="button"
                  accessibilityLabel={t('hadithReader.prev')}
                  style={[styles.navIcon, { borderColor: colors.border, backgroundColor: colors.surface, opacity: canPrev ? 1 : 0.4 }]}
                >
                  <Icon name="chevron" size={18} color={colors.text} flip={!rtl} />
                </Pressable>
                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={() => move(1)}
                  disabled={!canNext}
                  accessibilityRole="button"
                  accessibilityLabel={t('hadithReader.next')}
                  style={[styles.navIcon, { borderColor: colors.primary, backgroundColor: colors.primary, opacity: canNext ? 1 : 0.4 }]}
                >
                  <Icon name="chevron" size={18} color={colors.onPrimary} flip={rtl} />
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, paddingHorizontal: space(4) }}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('hadithReader.search')}
              placeholderTextColor={colors.textFaint}
              style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            />
            {query.trim() ? (
              <FlatList
                data={results}
                keyExtractor={(row) => `${row.section}-${row.index}`}
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: space(6) }}
                ListEmptyComponent={
                  <T variant="small" color={colors.textMuted} align="center" style={{ marginTop: space(6) }}>
                    {t('hadithReader.noResults')}
                  </T>
                }
                renderItem={({ item: row }) => (
                  <Pressable
                    onPress={() => openAt(row.section, row.index)}
                    accessibilityRole="button"
                    accessibilityLabel={row.text.slice(0, 40)}
                    style={[styles.result, { borderBottomColor: colors.border }]}
                  >
                    <T variant="tiny" color={colors.textFaint}>{row.chapter}</T>
                    <T variant="small" numberOfLines={2} style={{ marginTop: 2 }}>{row.text}</T>
                  </Pressable>
                )}
              />
            ) : (
              <>
                <View style={[styles.positionRow, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                  <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>{t('hadithReader.chapters')}</T>
                  <T variant="tiny" color={colors.textFaint}>{num(chapters.length, lang)}</T>
                </View>
                <ScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={{ paddingBottom: space(6) }}
                  keyboardShouldPersistTaps="handled"
                >
                  {chapters.map((chapter, chapterIndex) => (
                    <Pressable
                      key={`chapter-${chapterIndex}`}
                      onPress={() => openAt(chapterIndex, 0)}
                      accessibilityRole="button"
                      accessibilityLabel={chapter.name || `${t('hadithReader.untitledChapter')} ${num(chapterIndex + 1, lang)}`}
                      style={[styles.chapter, { borderBottomColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                    >
                      <T variant="small" style={{ flex: 1 }} numberOfLines={2}>
                        {chapter.name || `${t('hadithReader.untitledChapter')} ${num(chapterIndex + 1, lang)}`}
                      </T>
                      <T variant="tiny" color={colors.textFaint}>{num(chapter.rows.length, lang)}</T>
                      <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}
          </View>
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { height: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3) },
  positionRow: { alignItems: 'center', gap: space(2), paddingVertical: space(3) },
  foot: { alignItems: 'center', gap: space(2), marginTop: space(3) },
  action: {
    width: minTouch,
    height: minTouch,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  navIcon: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chapter: { alignItems: 'center', gap: space(3), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  result: { paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { padding: space(1) },
  pager: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
});
