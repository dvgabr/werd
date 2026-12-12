import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Card, PageHeader, SectionHeader } from '../../../src/components/layout';
import { radius, space } from '../../../src/theme';
import { latinDigits } from '../../../src/lib/format';
import {
  TOPIC_AYAH_COUNT,
  TOPIC_COUNT,
  TOPIC_FAMILIES,
  TOPIC_SOURCE,
  TOPIC_SURAHS,
  filterTopics,
  topicRangeLabel,
  type TopicMatch,
} from '../../../src/data/topics';

/** The source text is Arabic, so it keeps RTL even when the UI is English. */
const ARABIC = { writingDirection: 'rtl' as const, textAlign: 'right' as const };
/** The dataset's colours are light pastels, made for dark text. */
const ON_COLOR = '#1B1B1B';

function FilterChip({
  label,
  color,
  active,
  onPress,
}: {
  label: string;
  color?: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const fg = active ? (color ? ON_COLOR : colors.primary) : colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? color ?? colors.primarySoft : colors.surface,
          borderColor: active ? color ?? colors.primary : colors.border,
        },
      ]}
    >
      {color ? <View style={[styles.dot, { backgroundColor: active ? ON_COLOR : color }]} /> : null}
      <T variant="tiny" weight={active ? 'semibold' : 'regular'} color={fg} style={ARABIC} numberOfLines={2}>
        {label}
      </T>
    </Pressable>
  );
}

export default function TopicsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);

  const familyGroup = family ? TOPIC_FAMILIES.find((entry) => entry.family === family) ?? null : null;
  const matches = useMemo(() => filterTopics({ query, family, category }), [query, family, category]);
  const searching = query.trim().length > 0;
  const filtering = searching || Boolean(family);
  const categoryCount = TOPIC_FAMILIES.reduce((sum, entry) => sum + entry.categories.length, 0);
  const activeParts = [family, category].filter((value): value is string => Boolean(value));

  const subtitle = t('topics.subtitle')
    .replace('{topics}', latinDigits(String(TOPIC_COUNT)))
    .replace('{ayahs}', latinDigits(String(TOPIC_AYAH_COUNT)));

  const openTopic = (match: TopicMatch) => {
    router.push(`/quran/topics/${match.surah.number}?topic=${match.topic.id}`);
  };

  // A new family starts from all of its categories; tapping the active chip
  // again returns to every family.
  const chooseFamily = (next: string | null) => {
    setFamily(next);
    setCategory(null);
  };

  const clearFilters = () => {
    setQuery('');
    setFamily(null);
    setCategory(null);
  };

  const filterHeader = (
    <View style={{ gap: space(3), paddingBottom: space(2) }}>
      <Card>
        <View style={{ gap: space(3) }}>
          <View style={[styles.headerRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <T variant="small" weight="medium" style={{ flex: 1 }}>
              {t('topics.families')}
            </T>
            <T variant="tiny" color={colors.textFaint}>
              {`${latinDigits(String(TOPIC_FAMILIES.length))} · ${latinDigits(String(categoryCount))}`}
            </T>
          </View>
          <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <FilterChip label={t('topics.allFamilies')} active={!family} onPress={() => chooseFamily(null)} />
            {TOPIC_FAMILIES.map((entry) => (
              <FilterChip
                key={entry.family}
                label={entry.family}
                color={entry.family_color}
                active={family === entry.family}
                onPress={() => chooseFamily(family === entry.family ? null : entry.family)}
              />
            ))}
          </View>
          {familyGroup ? (
            <>
              <T variant="tiny" color={colors.textFaint}>
                {t('topics.category')}
              </T>
              <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <FilterChip label={t('topics.allCategories')} active={!category} onPress={() => setCategory(null)} />
                {familyGroup.categories.map((entry) => (
                  <FilterChip
                    key={entry.category}
                    label={entry.category}
                    color={entry.category_color}
                    active={category === entry.category}
                    onPress={() => setCategory(category === entry.category ? null : entry.category)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <T variant="tiny" color={colors.textFaint}>
            {t('topics.legendHint')}
          </T>
          <T variant="tiny" color={colors.textFaint} style={ARABIC}>
            {`${t('topics.source')}: ${TOPIC_SOURCE.book} — ${TOPIC_SOURCE.publisher}`}
          </T>
        </View>
      </Card>
      {filtering ? (
        <View
          style={[
            styles.activeRow,
            { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <T variant="tiny" color={colors.textMuted} style={[ARABIC, { flex: 1 }]} numberOfLines={1}>
            {activeParts.length ? activeParts.join(' · ') : `${t('topics.results')}: ${query.trim()}`}
          </T>
          <Pressable onPress={clearFilters} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('topics.clearFilters')}>
            <T variant="tiny" weight="semibold" color={colors.primary}>
              {t('topics.clearFilters')}
            </T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader title={t('topics.title')} subtitle={subtitle} />

      <View style={{ paddingHorizontal: space(4), paddingBottom: space(3) }}>
        <View
          style={[
            styles.search,
            { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <Icon name="search" size={16} color={colors.textFaint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('topics.search')}
            placeholderTextColor={colors.textFaint}
            style={[styles.input, { color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            accessibilityLabel={t('topics.search')}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('topics.clear')}>
              <Icon name="close" size={14} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {filtering ? (
        <FlatList
          data={matches}
          keyExtractor={(match) => match.topic.id}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24), gap: space(2) }}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          ListHeaderComponent={
            <View style={{ gap: space(2) }}>
              {filterHeader}
              <SectionHeader
                title={`${searching ? t('topics.results') : t('topics.filtered')} · ${latinDigits(
                  String(matches.length),
                )}`}
              />
            </View>
          }
          ListEmptyComponent={
            <Card>
              <T variant="small" color={colors.textMuted} align="center">
                {t('topics.empty')}
              </T>
            </Card>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => openTopic(item)}>
              <Card padded={false} style={{ padding: space(3) }}>
                <View style={[styles.topicRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.colorBar, { backgroundColor: item.topic.family_color }]} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <T variant="small" weight="medium" style={ARABIC} numberOfLines={2}>
                      {item.topic.topic}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={[ARABIC, { marginTop: 2 }]}>
                      {`${item.surah.name} · ${t('topics.range')} ${topicRangeLabel(item.topic)}`}
                    </T>
                    <T variant="tiny" color={colors.textMuted} style={ARABIC} numberOfLines={1}>
                      {item.topic.category}
                    </T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                </View>
              </Card>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={TOPIC_SURAHS}
          keyExtractor={(surah) => String(surah.number)}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24), gap: space(2) }}
          initialNumToRender={14}
          maxToRenderPerBatch={14}
          windowSize={7}
          ListHeaderComponent={
            <View style={{ gap: space(2) }}>
              {filterHeader}
              <SectionHeader title={t('topics.surahs')} />
            </View>
          }
          renderItem={({ item: surah }) => (
            <Pressable onPress={() => router.push(`/quran/topics/${surah.number}`)}>
              <Card padded={false} style={{ padding: space(3) }}>
                <View style={[styles.surahRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                    <T variant="tiny" weight="semibold" color={colors.primary}>
                      {latinDigits(String(surah.number))}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="body" weight="medium" style={ARABIC} numberOfLines={1}>
                      {surah.name}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                      {t('topics.topicCount').replace('{count}', latinDigits(String(surah.topics.length)))}
                    </T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                </View>
              </Card>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, height: 44, fontSize: 15 },
  headerRow: { alignItems: 'center', gap: space(2) },
  chips: { flexWrap: 'wrap', gap: space(2) },
  chip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space(2.5),
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  activeRow: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  surahRow: { alignItems: 'center', gap: space(3) },
  num: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  topicRow: { alignItems: 'center', gap: space(3) },
  colorBar: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
});
