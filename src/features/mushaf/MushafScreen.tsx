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
import { radius, shadows, space } from '../../theme';
import { Divider, MUSHAF, PageCartouche, PageFrame, SurahBand } from '../../components/mushaf/MushafChrome';
import {
  BASMALA,
  SURAHS,
  arabicDigits,
  hizbOfPage,
  juzNameAr,
  TOTAL_PAGES,
  firstPageOfJuz,
  firstPageOfSurah,
  pageDataWidth,
  pageLayout,
  pageLineEm,
  pageMaxEm,
  pageOf,
  type MushafWord,
} from '../../lib/mushaf';
import { TAJWEED_COLORS, TAJWEED_LEGEND, tajweedRuns } from '../../lib/tajweed';

const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/** Horizontal padding between the inner rule and the text, in dp. */
const INNER_PAD = 9;
/** The frame itself: outer rule, gap, inner rule, padding. */
const FRAME_PAD = 4;
/** The paper margin around the frame, in dp. */
const PAGE_PAD = 9;
/** Madinah mushaf proportions: the page is a little taller than it is wide. */
const PAGE_RATIO = 1.38;
const PAGE_HEADER_H = 22;
const PAGE_FOOTER_H = 34;
const MIN_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 30;
const MAX_PAGE_WIDTH = 620;
/** Leave a hair of slack so a measured line never touches the frame. */
const FIT_SLACK = 0.985;
/** The line box is 1.5× the face, with a little extra room for the frame. */
const LINE_FACTOR = 1.55;
/** Whole-page zoom steps. The mushaf grid never changes, only how big the page is drawn. */
const ZOOM_STEPS = [1, 1.25, 1.5, 1.8];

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
  const tajweed = settings.quranTajweed ?? true;

  const data = useMemo(() => pageOf(page), [page]);
  const layout = useMemo(() => pageLayout(page), [page]);
  const lineEm = useMemo(() => pageLineEm(page), [page]);

  // The opening pages contain fewer lines than a body page, so they can be set
  // larger. This also drops trailing blank slots on a short page.
  const slotCount = useMemo(() => {
    let last = 14;
    for (let i = layout.length - 1; i >= 0; i -= 1) {
      if (layout[i].kind !== 'blank') {
        last = i;
        break;
      }
    }
    return Math.max(1, last + 1);
  }, [layout]);

  // Fit a whole portrait page on screen first; only the actual page grows when
  // the reader zooms, and both axes scroll instead of reflowing the mushaf.
  const fitWidth =
    availWidth > 0
      ? Math.min(availWidth, availHeight > 0 ? availHeight / PAGE_RATIO : availWidth, MAX_PAGE_WIDTH)
      : 320;
  const pageWidth = fitWidth * zoom;
  const pageHeight = pageWidth * PAGE_RATIO;
  const contentWidth = Math.max(
    0,
    pageWidth - 2 * PAGE_PAD - 2 * (FRAME_PAD + 2) - 2 * INNER_PAD,
  );
  const textAreaHeight = Math.max(
    0,
    pageHeight - 2 * PAGE_PAD - 2 * (FRAME_PAD + 2) - PAGE_HEADER_H - PAGE_FOOTER_H,
  );

  // Every page is sized from its own widest line so no line has to wrap. Opening
  // pages with fewer lines grow until the height caps them.
  const widthFit =
    contentWidth > 0
      ? (contentWidth / Math.max(1, pageDataWidth(page), pageMaxEm(page))) * FIT_SLACK
      : 18;
  const heightFit =
    textAreaHeight > 0 ? (textAreaHeight * 0.96) / (slotCount * LINE_FACTOR) : 18;
  const pageSize = Math.max(
    MIN_PAGE_SIZE,
    Math.min(MAX_PAGE_SIZE, Math.floor(Math.min(widthFit, heightFit))),
  );
  const lineHeight = Math.max(1, Math.round(pageSize * 1.5));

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
    setAvailWidth(Math.max(0, e.nativeEvent.layout.width - 2 * space(3)));
    setAvailHeight(Math.max(0, e.nativeEvent.layout.height - 2 * space(2)));
  };

  return (
    <Screen scroll={false}>
      <PageHeader
        title={t('mushaf.title')}
        subtitle={`${t('mushaf.page')} ${page} ${t('mushaf.of')} ${TOTAL_PAGES} · ${t('mushaf.juz')} ${data.juz}`}
      />

      <View style={styles.body}>
        <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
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
        </View>

        <View style={styles.reader} onLayout={onFrame}>
          <GestureDetector gesture={swipe}>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space(2) }}
              showsVerticalScrollIndicator={false}
            >
              <ScrollView
                horizontal
                scrollEnabled={zoom > 1}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ alignItems: 'center', paddingHorizontal: space(3) }}
                style={{ direction: rtl ? 'rtl' : 'ltr' }}
              >
                <View
                  style={[
                    styles.page,
                    {
                      width: pageWidth,
                      height: pageHeight,
                      backgroundColor: MUSHAF.paper,
                      borderColor: MUSHAF.ruleSoft,
                    },
                    scheme === 'light' ? styles.pageShadow : styles.pageShadowDark,
                  ]}
                >
                  <View style={[styles.pageHeader, { flexDirection: 'row' }]}>
                    <T variant="tiny" color={MUSHAF.rule} style={styles.pageHeaderSide}>
                      {juzNameAr(data.juz)}
                    </T>
                    <T
                      variant="tiny"
                      color={MUSHAF.rule}
                      align="center"
                      numberOfLines={1}
                      style={{ flex: 1, writingDirection: 'rtl' }}
                    >
                      {surahLabel}
                    </T>
                    <T variant="tiny" color={MUSHAF.rule} style={styles.pageHeaderSide}>
                      {`الحزب ${arabicDigits(hizb.hizb)}`}
                    </T>
                  </View>

                  <PageFrame padding={FRAME_PAD} style={styles.frame}>
                    <View style={{ flex: 1, paddingHorizontal: INNER_PAD, paddingTop: space(1) }}>
                      <View style={{ flex: 1 }}>
                        {layout.slice(0, slotCount).map((line, index) => {
                          if (line.kind === 'band') {
                            return (
                              <View
                                key={`band-${index}`}
                                testID={`mb-${index}`}
                                style={[styles.slot, { justifyContent: 'center' }]}
                              >
                                <SurahBand
                                  name={`سُورَةُ ${surahNameOf(line.surah, lang)}`}
                                  width={Math.max(200, contentWidth + 2 * INNER_PAD - 26)}
                                  height={Math.max(18, Math.min(30, Math.round(pageSize * 1.45)))}
                                />
                              </View>
                            );
                          }
                          if (line.kind === 'basmala') {
                            return (
                              <View
                                key={`b-${index}`}
                                testID={`mb-basmala-${index}`}
                                style={[styles.slot, { justifyContent: 'center' }]}
                              >
                                <T
                                  variant="quran"
                                  color={MUSHAF.ink}
                                  align="center"
                                  numberOfLines={1}
                                  allowFontScaling={false}
                                  maxFontSizeMultiplier={1}
                                  style={{
                                    fontSize: Math.round(pageSize * 0.94),
                                    lineHeight: Math.round(pageSize * 1.32),
                                    writingDirection: 'rtl',
                                  }}
                                >
                                  {BASMALA}
                                </T>
                              </View>
                            );
                          }
                          if (line.kind === 'blank') {
                            return <View key={`e-${index}`} style={styles.slot} />;
                          }
                          // A pause mark belongs to the word before it, exactly as it is
                          // printed; keeping it as its own flex item would float it in a gap.
                          const clusters = clustersOf(line.words);
                          const naturalPx = (lineEm[index] ?? 0) * pageSize;
                          const neededGap =
                            clusters.length > 1
                              ? (contentWidth - naturalPx) / (clusters.length - 1)
                              : Infinity;
                          const justify =
                            contentWidth > 0 &&
                            clusters.length > 1 &&
                            naturalPx >= contentWidth * 0.5 &&
                            neededGap <= pageSize * 2.6;
                          return (
                            <View
                              key={`l-${index}`}
                              testID={`ml-${index}`}
                              style={[
                                styles.slot,
                                {
                                  flexDirection: 'row',
                                  flexWrap: 'nowrap',
                                  direction: 'rtl',
                                  justifyContent: justify ? 'space-between' : 'center',
                                  gap: justify ? 0 : Math.round(pageSize * 0.24),
                                },
                              ]}
                            >
                              {clusters.map((cluster, i) => (
                                <MushafClusterView
                                  key={`w-${index}-${i}`}
                                  cluster={cluster}
                                  size={pageSize}
                                  lineHeight={lineHeight}
                                  color={MUSHAF.ink}
                                  tajweed={tajweed}
                                />
                              ))}
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.pageFoot}>
                        <Divider width={contentWidth} />
                        <View style={[styles.footRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                          <T variant="tiny" color={MUSHAF.ruleSoft} style={{ flex: 1, writingDirection: 'rtl' }}>
                            {juzNameAr(data.juz)}
                          </T>
                          <PageCartouche label={arabicDigits(page)} />
                          <T variant="tiny" color={MUSHAF.ruleSoft} style={{ flex: 1, writingDirection: 'rtl', textAlign: 'right' }}>
                            {hizb.starts ? `الحزب ${arabicDigits(hizb.hizb)}` : surahLabel}
                          </T>
                        </View>
                      </View>
                    </View>
                  </PageFrame>
                </View>
              </ScrollView>
            </ScrollView>
          </GestureDetector>
        </View>

        {tajweed ? <TajweedLegend /> : null}

        <View style={styles.footer}>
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
            <Pressable
              onPress={() => updateSettings({ quranTajweed: !tajweed })}
              style={[
                styles.tajweedToggle,
                {
                  borderColor: tajweed ? colors.primary : colors.border,
                  backgroundColor: tajweed ? colors.primarySoft : colors.surface,
                  flexDirection: rtl ? 'row-reverse' : 'row',
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: tajweed }}
              accessibilityLabel={t('mushaf.tajweed')}
            >
              <View style={[styles.tajweedDots, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                {TAJWEED_LEGEND.slice(0, 4).map((item) => (
                  <View key={item.rule} style={[styles.tajweedDot, { backgroundColor: TAJWEED_COLORS[item.rule] }]} />
                ))}
              </View>
              <T variant="tiny" weight={tajweed ? 'semibold' : 'regular'} color={tajweed ? colors.primary : colors.textMuted}>
                {t('mushaf.tajweed')}
              </T>
            </Pressable>
          </View>
          <T variant="tiny" color={colors.textFaint} align="center" numberOfLines={1}>
            {t('mushaf.hint')}
          </T>
        </View>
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

function TajweedLegend() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={[styles.legend, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
    >
      {TAJWEED_LEGEND.map((item) => (
        <View key={item.rule} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: TAJWEED_COLORS[item.rule] }]} />
          <T variant="tiny" color={colors.textMuted}>
            {t(item.labelKey)}
          </T>
        </View>
      ))}
    </ScrollView>
  );
}

/**
 * A line is drawn as a run of clusters. A standalone pause mark (ۖ ۗ …) looks
 * wrong with a full word gap around it, so it is attached to the word before it
 * while the underlying word list keeps the exact layout tokens.
 */
type WordCluster = { parts: MushafWord[]; end: number | null };

const PAUSE_MARK = /^[\u06D6-\u06DC]+$/;

function clustersOf(words: MushafWord[]): WordCluster[] {
  const clusters: WordCluster[] = [];
  for (const word of words) {
    const previous = clusters[clusters.length - 1];
    if (previous && PAUSE_MARK.test(word.text)) {
      previous.parts.push(word);
      if (word.ayahEnd !== null) previous.end = word.ayahEnd;
    } else {
      clusters.push({ parts: [word], end: word.ayahEnd });
    }
  }
  return clusters;
}

function MushafClusterView({
  cluster,
  size,
  lineHeight,
  color,
  tajweed,
}: {
  cluster: WordCluster;
  size: number;
  lineHeight: number;
  color: string;
  tajweed: boolean;
}) {
  const textStyle = {
    fontSize: size,
    lineHeight,
    writingDirection: 'rtl' as const,
  };
  return (
    <T
      variant="quran"
      color={color}
      numberOfLines={1}
      allowFontScaling={false}
      maxFontSizeMultiplier={1}
      style={[textStyle, { flexShrink: 0 }]}
    >
      {cluster.parts.map((word, partIndex) => {
        const runs = tajweed && word.tajweed ? tajweedRuns(word.text, word.tajweed) : null;
        if (!runs) return word.text;
        return runs.map((run, runIndex) => (
          <T
            key={`${partIndex}-${runIndex}`}
            variant="quran"
            color={run.rule ? TAJWEED_COLORS[run.rule] : color}
            allowFontScaling={false}
            maxFontSizeMultiplier={1}
            style={textStyle}
          >
            {run.text}
          </T>
        ));
      })}
      {cluster.end !== null ? (
        <T
          variant="quran"
          color={MUSHAF.rule}
          allowFontScaling={false}
          maxFontSizeMultiplier={1}
          style={{ fontSize: Math.round(size * 0.78), lineHeight, writingDirection: 'rtl' }}
        >
          {`\u00A0\u06DD${arabicDigits(cluster.end)}`}
        </T>
      ) : null}
    </T>
  );
}

function surahNameOf(n: number, lang: 'ar' | 'en'): string {
  const s = SURAHS.find((x) => x.n === n);
  if (!s) return '';
  return lang === 'ar' ? s.name : s.en;
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  toolbar: { alignItems: 'center', gap: space(2) },
  navBtn: { width: 34, height: 34, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  jumpBtn: { flex: 1, minHeight: 34, paddingHorizontal: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  reader: { flex: 1, minHeight: 180 },
  page: { borderRadius: 3, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: PAGE_PAD, paddingVertical: PAGE_PAD },
  pageShadow: { ...shadows.floating, shadowOpacity: 0.14, shadowColor: '#3A2C16' },
  pageShadowDark: { ...shadows.floating, shadowOpacity: 0.42, shadowColor: '#000000' },
  pageHeader: { height: PAGE_HEADER_H, alignItems: 'center', paddingHorizontal: space(1), gap: space(2) },
  pageHeaderSide: { maxWidth: '30%', writingDirection: 'rtl' },
  frame: { flex: 1 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pageFoot: { height: PAGE_FOOTER_H, justifyContent: 'flex-end', paddingBottom: space(1) },
  footRow: { alignItems: 'center', justifyContent: 'space-between', width: '100%' },
  footer: { gap: 2, paddingHorizontal: space(4), paddingBottom: space(3) },
  footerRow: { alignItems: 'center', justifyContent: 'center', gap: space(2) },
  zoomGroup: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, padding: 2, gap: 2 },
  zoomBtn: { minWidth: 34, paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, alignItems: 'center' },
  tajweedToggle: { alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2), paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  tajweedDots: { alignItems: 'center', gap: 2 },
  tajweedDot: { width: 5, height: 5, borderRadius: 3 },
  legend: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(1) },
  legendItem: { alignItems: 'center', gap: space(1), flexDirection: 'row' },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  sheetRow: { alignItems: 'center', gap: space(2), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
});
