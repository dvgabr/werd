import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useStore } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { PageHeader, Screen } from '../../components/layout';
import { Sheet } from '../../components/Sheet';
import { Icon } from '../../components/Icon';
import { radius, space } from '../../theme';
import { Divider, MUSHAF, PageCartouche, PageFrame, SurahBand } from '../../components/mushaf/MushafChrome';
import {
  BASMALA,
  SURAHS,
  arabicDigits,
  hizbOfPage,
  juzNameAr,
  TOTAL_PAGES,
  WIDEST_LINE_EM,
  firstPageOfJuz,
  firstPageOfSurah,
  pageDataWidth,
  pageLayout,
  pageLineEm,
  pageMaxEm,
  pageOf,
} from '../../lib/mushaf';

const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/** Horizontal padding between the inner rule and the text, in dp. */
const INNER_PAD = 10;
/** The frame itself: outer rule, gap, inner rule, padding. */
const FRAME_PAD = 8.7;
/** Breathing room under the last line before the footer rule, in dp. */
const FOOT_GAP = 12;
const MIN_PAGE_SIZE = 11;
const MAX_PAGE_SIZE = 26;
/** Leave a hair of slack so a measured line never touches the frame. */
const FIT_SLACK = 0.98;
/** Whole-page zoom steps. The mushaf grid never changes, only how big the page is drawn. */
const ZOOM_STEPS = [1, 1.3, 1.6, 2];

export default function MushafScreen() {
  const params = useLocalSearchParams<{ page?: string }>();
  const { colors, scheme } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const ready = useStore((s) => s.ready);

  const start = Number(params.page ?? settings.quranPage ?? 1);
  const [page, setPage] = useState(() => Math.max(1, Math.min(TOTAL_PAGES, Math.floor(start) || 1)));

  // The saved position lives in the settings row, which is read after the first
  // render. Without this, opening the mushaf on launch always started at page 1.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || params.page || !ready) return;
    restored.current = true;
    const saved = Math.max(1, Math.min(TOTAL_PAGES, Math.floor(Number(settings.quranPage) || 1)));
    setPage(saved);
  }, [params.page, ready, settings.quranPage]);
  const [sheet, setSheet] = useState<null | 'surah' | 'juz'>(null);
  const [availWidth, setAvailWidth] = useState(0);
  const [availHeight, setAvailHeight] = useState(0);
  const zoom = settings.quranZoom ?? 1;

  const data = useMemo(() => pageOf(page), [page]);
  const layout = useMemo(() => pageLayout(page), [page]);
  const lineEm = useMemo(() => pageLineEm(page), [page]);

  // Every page is sized from its own widest line, capped by the widest line in the
  // whole mushaf, so page sizes stay close to each other like a printed copy.
  // Zooming scales the whole page, so the layout is measured at the zoomed width and
  // the mushaf grid is unchanged.
  const pageWidth = availWidth * zoom;
  const contentWidth = pageWidth > 0 ? pageWidth - 2 * (FRAME_PAD + INNER_PAD) : 0;
  const baseSize = contentWidth > 0 ? Math.floor((contentWidth / WIDEST_LINE_EM) * FIT_SLACK) : 17;
  const fitSize = contentWidth > 0 ? Math.floor((contentWidth / Math.max(pageDataWidth(page), pageMaxEm(page))) * FIT_SLACK) : 17;
  const size = Math.max(MIN_PAGE_SIZE, Math.min(MAX_PAGE_SIZE, Math.min(baseSize, fitSize)));
  // The two opening pages carry far fewer words than a body page and the printed
  // copy sets them larger. They take the biggest size that still fits the frame
  // width and lets all fifteen slots fit the screen height.
  const heightCap = availHeight > 0 ? Math.floor((availHeight - 96) / (15 * 1.72)) : MAX_PAGE_SIZE;
  const openingSize = Math.max(MIN_PAGE_SIZE, Math.min(MAX_PAGE_SIZE, Math.min(fitSize, heightCap)));
  const pageSize = page <= 2 ? openingSize : size;
  const slotHeight = Math.round(pageSize * 1.72);

  // A page is justified as a whole, like a printed page: it is justified unless its
  // typical line would need gaps beyond 2.2x the page's font size, which only happens
  // on pages of very short ayat such as al-Fatiha. Those pages are centred instead.
  const pageJustify = useMemo(() => {
    if (contentWidth <= 0) return false;
    const gaps: number[] = [];
    layout.forEach((line, index) => {
      if (line.kind !== 'text' || line.words.length < 2) return;
      const natural = (lineEm[index] ?? 0) * pageSize;
      gaps.push((contentWidth - natural) / (line.words.length - 1));
    });
    if (gaps.length === 0) return false;
    const sorted = [...gaps].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    return median <= pageSize * 2.2;
  }, [contentWidth, layout, lineEm, pageSize]);

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(1, Math.min(TOTAL_PAGES, next));
      setPage((current) => {
        if (clamped !== current) updateSettings({ quranPage: clamped });
        return clamped;
      });
    },
    [updateSettings],
  );

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-24, 24])
        .failOffsetY([-14, 14])
        .onEnd((e) => {
          if (zoom > 1) return;
          if (Math.abs(e.translationX) < 60 || Math.abs(e.translationY) > 40) return;
          // Arabic books turn forward to the left, so a leftward drag is the next page.
          if (e.translationX < 0) runOnJS(go)(page + 1);
          else runOnJS(go)(page - 1);
        }),
    [go, page, zoom],
  );

  const surahLabel = data.surahs.map((n) => surahNameOf(n, lang)).join(' · ');
  const hizb = hizbOfPage(page);
  const onFrame = (e: LayoutChangeEvent) => {
    setAvailWidth(e.nativeEvent.layout.width - 2 * space(4));
    setAvailHeight(e.nativeEvent.layout.height);
  };

  return (
    <Screen>
      <PageHeader
        title={t('mushaf.title')}
        subtitle={`${t('mushaf.page')} ${page} ${t('mushaf.of')} ${TOTAL_PAGES} · ${t('mushaf.juz')} ${data.juz}`}
      />

      <View style={{ paddingHorizontal: space(4), gap: space(3) }} onLayout={onFrame}>
        <View style={[styles.toolbar, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={() => go(page - 1)}
            disabled={page <= 1}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('mushaf.prev')}
            style={[styles.navBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: page <= 1 ? 0.35 : 1 }]}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={!rtl} />
          </Pressable>
          <Pressable
            onPress={() => setSheet('surah')}
            style={[styles.jumpBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityRole="button"
          >
            <T variant="tiny" color={colors.text} numberOfLines={1}>
              {surahLabel}
            </T>
          </Pressable>
          <Pressable
            onPress={() => setSheet('juz')}
            style={[styles.jumpBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            accessibilityRole="button"
          >
            <T variant="tiny" color={colors.text}>
              {`${t('mushaf.juz')} ${data.juz}`}
            </T>
          </Pressable>
          <Pressable
            onPress={() => go(page + 1)}
            disabled={page >= TOTAL_PAGES}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('mushaf.next')}
            style={[styles.navBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: page >= TOTAL_PAGES ? 0.35 : 1 }]}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={rtl} />
          </Pressable>
        </View>

        <GestureDetector gesture={swipe}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space(6) }}>
            <ScrollView horizontal scrollEnabled={zoom > 1} showsHorizontalScrollIndicator={false} style={{ direction: rtl ? 'rtl' : 'ltr' }}>
              <View style={{ width: pageWidth || undefined }}>
                <View
                  style={[
                    styles.page,
                    {
                      backgroundColor: scheme === 'dark' ? MUSHAF.paper : MUSHAF.paper,
                      borderColor: MUSHAF.rule,
                    },
                  ]}
                >
                  <View
                    style={[styles.pageHeader, { flexDirection: 'row', justifyContent: 'space-between' }]}
                  >
                    <T variant="tiny" color={MUSHAF.rule} style={{ writingDirection: 'rtl' }}>
                      {juzNameAr(data.juz)}
                    </T>
                    <T variant="tiny" color={MUSHAF.rule} style={{ writingDirection: 'rtl' }}>
                      {surahLabel}
                    </T>
                  </View>

                  <PageFrame padding={3}>
                    <View style={{ paddingHorizontal: INNER_PAD }}>
                      <View style={{ paddingTop: space(2) }}>
                        {layout.map((line, index) => {
                          if (line.kind === 'band') {
                            return (
                              <View key={`band-${index}`} testID={`mb-${index}`} style={[styles.slot, { height: slotHeight, justifyContent: 'center' }]}>
                                <SurahBand
                                  name={`سُورَةُ ${surahNameOf(line.surah, lang)}`}
                                  width={Math.max(200, contentWidth + 2 * INNER_PAD - 26)}
                                  height={Math.max(20, slotHeight - 2)}
                                />
                              </View>
                            );
                          }
                          if (line.kind === 'basmala') {
                            return (
                              <View key={`b-${index}`} testID={`mb-basmala-${index}`} style={[styles.slot, { height: slotHeight }]}>
                                <T
                                  variant="quran"
                                  color={MUSHAF.ink}
                                  align="center"
                                  numberOfLines={1}
                                  style={{ fontSize: Math.round(pageSize * 0.94), lineHeight: Math.round(pageSize * 1.4) }}
                                >
                                  {BASMALA}
                                </T>
                              </View>
                            );
                          }
                          if (line.kind === 'blank') {
                            return <View key={`e-${index}`} style={{ height: slotHeight }} />;
                          }
                          const naturalPx = (lineEm[index] ?? 0) * pageSize;
                          const naturalGap = Math.round(pageSize * 0.28);
                          const neededGap = line.words.length > 1 ? (contentWidth - naturalPx) / (line.words.length - 1) : Infinity;
                          const justify = contentWidth > 0 && pageJustify && line.words.length > 1 && neededGap <= pageSize * 3.2;
                          return (
                            <View
                              key={`l-${index}`}
                              testID={`ml-${index}`}
                              style={[
                                styles.slot,
                                {
                                  height: slotHeight,
                                  flexDirection: 'row',
                                  flexWrap: 'nowrap',
                                  direction: 'rtl',
                                  justifyContent: justify ? 'space-between' : 'center',
                                  gap: justify ? 0 : naturalGap,
                                },
                              ]}
                            >
                              {line.words.map((w, i) => (
                                <T
                                  key={`w-${index}-${i}`}
                                  testID={`mw-${index}-${i}`}
                                  variant="quran"
                                  color={MUSHAF.ink}
                                  numberOfLines={1}
                                  style={{ fontSize: pageSize, lineHeight: Math.round(pageSize * 1.5), flexShrink: 0 }}
                                >
                                  {w.text}
                                  {w.ayahEnd !== null ? (
                                    <T
                                      variant="quran"
                                      color={MUSHAF.rule}
                                      style={{ fontSize: Math.round(pageSize * 1.16), lineHeight: Math.round(pageSize * 1.5) }}
                                    >
                                      {` \u06DD${arabicDigits(w.ayahEnd)}`}
                                    </T>
                                  ) : null}
                                </T>
                              ))}
                            </View>
                          );
                        })}
                      </View>

                      <View style={[styles.pageFoot, { marginTop: FOOT_GAP }]}>
                        <Divider width={contentWidth} />
                        <View style={[styles.footRow, { flexDirection: 'row' }]}>
                          <PageCartouche label={arabicDigits(page)} />
                          {hizb.starts ? (
                            <T variant="tiny" color={MUSHAF.rule} style={{ writingDirection: 'rtl', marginStart: space(3) }}>
                              {`الحزب ${arabicDigits(hizb.hizb)}`}
                            </T>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </PageFrame>
                </View>
              </View>
            </ScrollView>

            <View style={[styles.footerRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.zoomGroup, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                {ZOOM_STEPS.map((z) => {
                  const on = Math.abs(zoom - z) < 0.01;
                  return (
                    <Pressable
                      key={z}
                      onPress={() => updateSettings({ quranZoom: z })}
                      style={[styles.zoomBtn, on && { backgroundColor: colors.primarySoft }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('mushaf.zoom')} ${z}`}
                    >
                      <T variant="tiny" weight={on ? 'semibold' : 'regular'} color={on ? colors.primary : colors.textMuted} style={{ writingDirection: 'ltr' }}>
                        {`${z}×`}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T variant="tiny" color={colors.textFaint} style={{ flex: 1, textAlign: rtl ? 'left' : 'right' }}>
                {t('mushaf.hint')}
              </T>
            </View>
          </ScrollView>
        </GestureDetector>
      </View>

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === 'juz' ? t('mushaf.juz') : t('mushaf.surah')}>
        <ScrollView style={{ maxHeight: 420 }}>
          {(sheet === 'juz' ? JUZ : SURAHS.map((s) => s.n)).map((n) => {
            const isJuz = sheet === 'juz';
            const target = isJuz ? firstPageOfJuz(n) : firstPageOfSurah(n);
            const label = isJuz ? `${t('mushaf.juz')} ${n}` : surahNameOf(n, lang);
            return (
              <Pressable
                key={`${sheet}-${n}`}
                onPress={() => {
                  go(target);
                  setSheet(null);
                }}
                style={[styles.sheetRow, { flexDirection: rtl ? 'row-reverse' : 'row', borderBottomColor: colors.border }]}
              >
                <T variant="small" color={colors.text} style={{ flex: 1 }}>
                  {label}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
                  {`${target}`}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

function surahNameOf(n: number, lang: 'ar' | 'en'): string {
  const s = SURAHS.find((x) => x.n === n);
  if (!s) return '';
  return lang === 'ar' ? s.name : s.en;
}

const styles = StyleSheet.create({
  toolbar: { alignItems: 'center', gap: space(2) },
  navBtn: { width: 34, height: 34, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  jumpBtn: { flex: 1, minHeight: 34, paddingHorizontal: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  page: { borderWidth: 1, borderRadius: radius.md, paddingVertical: space(2), paddingHorizontal: space(1) },
  pageHeader: { paddingHorizontal: space(2), paddingBottom: space(2) },
  pageFoot: { alignItems: 'center', gap: space(2), paddingBottom: space(1) },
  footRow: { alignItems: 'center', justifyContent: 'flex-start', width: '100%', paddingStart: space(1) },
  footSide: { flex: 1, alignItems: 'center' },
  slot: { alignItems: 'center', justifyContent: 'center' },
  footerRow: { alignItems: 'center', gap: space(2), marginTop: space(3) },
  zoomGroup: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, padding: 2, gap: 2 },
  zoomBtn: { minWidth: 34, paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, alignItems: 'center' },
  sheetRow: { alignItems: 'center', gap: space(2), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
});
