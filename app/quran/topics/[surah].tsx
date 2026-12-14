import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { ReaderTextControls, useReaderText } from '../../../src/components/ReaderTextControls';
import { Icon } from '../../../src/components/Icon';
import { Segmented } from '../../../src/components/controls';
import { Sheet } from '../../../src/components/Sheet';
import { Card, Screen, PageHeader, SectionHeader } from '../../../src/components/layout';
import { radius, space } from '../../../src/theme';
import { quranProvider, surahDisplayName } from '../../../src/content';
import { latinDigits } from '../../../src/lib/format';
import {
  TOPIC_SOURCE,
  ayahCategory,
  topicAyahNumbers,
  topicById,
  topicColor,
  topicRangeLabel,
  topicSurah,
} from '../../../src/data/topics';

const ARABIC = { writingDirection: 'rtl' as const };
/** The dataset's colours are light pastels, made for dark text. */
const ON_COLOR = '#1B1B1B';

type ColorMode = 'family' | 'category';

export default function SurahTopicsScreen() {
  const params = useLocalSearchParams<{ surah: string; topic?: string }>();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const [mode, setMode] = useState<ColorMode>('family');
  const reading = useReaderText();

  const number = Number(params.surah);
  const surah = topicSurah(number);
  const quranSurah = quranProvider.surah(number);

  // The search screen deep-links a topic with `?topic=`; keying the manual
  // override by the incoming params lets a second search result replace the
  // first one instead of reusing stale state on the same mounted route.
  const paramTopicId = params.topic && topicById(params.topic) ? params.topic : null;
  const selectionKey = `${number}:${paramTopicId ?? ''}`;
  const [manual, setManual] = useState<{ key: string; id: string | null } | null>(null);
  const selectedId = manual && manual.key === selectionKey ? manual.id : paramTopicId;
  const setSelectedId = (id: string | null) => setManual({ key: selectionKey, id });
  const selected = selectedId ? topicById(selectedId)?.topic ?? null : null;

  const title = quranSurah ? surahDisplayName(quranSurah.name) : surah?.name ?? t('topics.title');
  const subtitle = surah
    ? `${t('topics.topicCount').replace('{count}', latinDigits(String(surah.topics.length)))} · ${t('topics.ayahCount').replace(
        '{count}',
        latinDigits(String(surah.ayah_count)),
      )}`
    : t('topics.title');

  return (
    <Screen scroll={false}>
      <PageHeader title={title} subtitle={subtitle} actions={<ReaderTextControls />} />
      <FlatList
        data={surah?.topics ?? []}
        keyExtractor={(topic) => topic.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24), gap: space(2) }}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ gap: space(3), paddingBottom: space(2) }}>
            <Segmented
              options={[
                { key: 'family', label: t('topics.general') },
                { key: 'category', label: t('topics.detailed') },
              ]}
              value={mode}
              onChange={setMode}
            />
            <SectionHeader title={t('topics.title')} />
          </View>
        }
        ListEmptyComponent={
          <Card>
            <T variant="small" color={colors.textMuted} align="center">
              {t('topics.empty')}
            </T>
          </Card>
        }
        renderItem={({ item }) => {
          const color = topicColor(item, mode);
          return (
            <Pressable onPress={() => setSelectedId(item.id)}>
              <Card padded={false} style={{ padding: space(3) }}>
                <View style={[styles.topicRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.colorBar, { backgroundColor: color }]} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={[styles.rangeRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <View style={[styles.rangeChip, { backgroundColor: colors.surfaceAlt }]}>
                        <T variant="tiny" weight="medium" color={colors.textMuted} style={{ writingDirection: 'ltr' }}>
                          {topicRangeLabel(item)}
                        </T>
                      </View>
                      {item.parent_range ? (
                        <View style={[styles.rangeChip, { backgroundColor: colors.primarySoft }]}>
                          <T variant="tiny" color={colors.primary}>
                            {t('topics.parent').replace(
                              '{range}',
                              `${latinDigits(String(item.parent_range[0]))}–${latinDigits(String(item.parent_range[1]))}`,
                            )}
                          </T>
                        </View>
                      ) : null}
                    </View>
                    <T variant="small" weight="medium" style={ARABIC}>
                      {item.topic}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={ARABIC} numberOfLines={1}>
                      {mode === 'category' ? item.category : item.family}
                    </T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                </View>
              </Card>
            </Pressable>
          );
        }}
      />

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected ? `${title} · ${topicRangeLabel(selected)}` : undefined}
      >
        {selected ? (
          <View style={{ gap: space(4) }}>
            <View style={{ gap: space(2.5) }}>
              <T variant="body" weight="medium" style={ARABIC}>
                {selected.topic}
              </T>
              <View style={[styles.classRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.dot, { backgroundColor: selected.family_color }]} />
                <T variant="tiny" color={colors.textMuted} style={[ARABIC, { flex: 1 }]}>
                  {`${t('topics.family')}: ${selected.family}`}
                </T>
              </View>
              <View style={[styles.classRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.dot, { backgroundColor: selected.category_color }]} />
                <T variant="tiny" color={colors.textMuted} style={[ARABIC, { flex: 1 }]}>
                  {`${t('topics.category')}: ${selected.category}`}
                </T>
              </View>
              {selected.more_categories?.length ? (
                <View style={{ gap: space(1.5) }}>
                  <T variant="tiny" color={colors.textFaint}>
                    {t('topics.moreCategories')}
                  </T>
                  {selected.more_categories.map((more, index) => (
                    <T key={`${more.family}-${index}`} variant="tiny" color={colors.textMuted} style={ARABIC}>
                      {`${more.family} · ${more.category}`}
                    </T>
                  ))}
                </View>
              ) : null}
            </View>

            <View style={{ gap: space(2) }}>
              <SectionHeader title={t('topics.verses')} />
              {topicAyahNumbers(selected).map((ayah) => {
                const text = quranSurah?.ayahs[ayah - 1]?.[0];
                if (!text) return null;
                const single = ayahCategory(selected, ayah);
                const color = single ? (mode === 'category' ? single.category_color : single.family_color) : topicColor(selected, mode);
                return (
                  <View key={ayah} style={[styles.ayahCard, { backgroundColor: color, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <View style={styles.ayahNum}>
                      <T variant="tiny" color={ON_COLOR}>
                        {latinDigits(String(ayah))}
                      </T>
                    </View>
                    <T variant="quran" color={ON_COLOR} style={[ARABIC, { flex: 1, fontSize: reading.size + 3, lineHeight: reading.lineHeight + 4, textAlign: reading.align }]}>
                      {text}
                    </T>
                  </View>
                );
              })}
            </View>

            {selected.note ? (
              <View style={{ gap: space(1.5) }}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('topics.note')}
                </T>
                <T variant="tiny" color={colors.textMuted} style={ARABIC}>
                  {selected.note}
                </T>
              </View>
            ) : null}

            <View style={{ gap: space(1.5) }}>
              <T variant="tiny" color={colors.textFaint}>
                {`${t('topics.pages')}: ${(selected.pages ?? []).join(', ')}`}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {`${t('topics.source')}: ${TOPIC_SOURCE.book} — ${TOPIC_SOURCE.publisher}`}
              </T>
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topicRow: { alignItems: 'center', gap: space(3) },
  colorBar: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  rangeRow: { alignItems: 'center', gap: space(1.5), flexWrap: 'wrap' },
  rangeChip: { paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill },
  classRow: { alignItems: 'center', gap: space(2) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  ayahCard: { alignItems: 'flex-start', gap: space(2), padding: space(3), borderRadius: radius.md },
  ayahNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
});
