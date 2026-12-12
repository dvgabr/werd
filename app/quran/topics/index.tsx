import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Button } from '../../../src/components/controls';
import { Sheet } from '../../../src/components/Sheet';
import { Card, PageHeader, SectionHeader } from '../../../src/components/layout';
import { radius, space } from '../../../src/theme';
import { latinDigits } from '../../../src/lib/format';
import {
  TOPIC_AYAH_COUNT,
  TOPIC_CATEGORY_COUNTS,
  TOPIC_COUNT,
  TOPIC_FAMILIES,
  TOPIC_FAMILY_COUNTS,
  TOPIC_SOURCE,
  TOPIC_SURAHS,
  filterTopics,
  topicRangeLabel,
  type Topic,
} from '../../../src/data/topics';

/** The source text is Arabic, so it keeps RTL even when the UI is English. */
const ARABIC = { writingDirection: 'rtl' as const, textAlign: 'right' as const };

type FilterSection = { key: string; number: number; name: string; data: Topic[] };

function FilterRow({
  label,
  color,
  count,
  active,
  onPress,
}: {
  label: string;
  color: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.filterRow,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          borderColor: active ? colors.primary : colors.border,
          backgroundColor: active ? colors.primarySoft : colors.surface,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <T
        variant="small"
        weight={active ? 'semibold' : 'regular'}
        color={active ? colors.primary : colors.text}
        style={[ARABIC, { flex: 1 }]}
        numberOfLines={2}
      >
        {label}
      </T>
      <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>
        {latinDigits(String(count))}
      </T>
      {active ? <Icon name="check" size={14} color={colors.primary} strokeWidth={2.4} /> : null}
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
  const [filterOpen, setFilterOpen] = useState(false);

  const matches = useMemo(() => filterTopics({ query, family, category }), [query, family, category]);
  const searching = query.trim().length > 0;
  const filtering = searching || Boolean(family);
  const categoryCount = TOPIC_FAMILIES.reduce((sum, entry) => sum + entry.categories.length, 0);
  const activeParts = [family, category].filter((value): value is string => Boolean(value));

  // Results keep mushaf order but are grouped under their surah, so a long list
  // of matches across the whole Quran stays readable.
  const sections = useMemo<FilterSection[]>(() => {
    const map = new Map<number, FilterSection>();
    for (const match of matches) {
      let section = map.get(match.surah.number);
      if (!section) {
        section = { key: String(match.surah.number), number: match.surah.number, name: match.surah.name, data: [] };
        map.set(match.surah.number, section);
      }
      section.data.push(match.topic);
    }
    return [...map.values()];
  }, [matches]);

  const subtitle = t('topics.subtitle')
    .replace('{topics}', latinDigits(String(TOPIC_COUNT)))
    .replace('{ayahs}', latinDigits(String(TOPIC_AYAH_COUNT)));

  const openTopic = (surah: number, topicId: string) => {
    router.push(`/quran/topics/${surah}?topic=${topicId}`);
  };

  // Tapping the active family again returns to every family; a category pick
  // only belongs to one family, so it starts cleared.
  const chooseFamily = (next: string | null) => {
    setFamily(next);
    setCategory(null);
  };

  // A category is the deepest level, so closing the sheet shows the results.
  const chooseCategory = (next: string | null) => {
    setCategory(next);
    setFilterOpen(false);
  };

  const clearFilters = () => {
    setFamily(null);
    setCategory(null);
  };

  const renderTopic = (topic: Topic, surahNumber: number) => (
    <Pressable onPress={() => openTopic(surahNumber, topic.id)} style={{ marginTop: space(2) }}>
      <Card padded={false} style={{ padding: space(3) }}>
        <View style={[styles.topicRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={[styles.colorBar, { backgroundColor: topic.family_color }]} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="small" weight="medium" style={ARABIC} numberOfLines={2}>
              {topic.topic}
            </T>
            <T variant="tiny" color={colors.textFaint} style={[ARABIC, { marginTop: 2 }]}>
              {`${t('topics.range')} ${topicRangeLabel(topic)}`}
            </T>
            <T variant="tiny" color={colors.textMuted} style={ARABIC} numberOfLines={1}>
              {topic.category}
            </T>
          </View>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </View>
      </Card>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader title={t('topics.title')} subtitle={subtitle} />

      <View style={{ paddingHorizontal: space(4), paddingBottom: space(3), gap: space(2) }}>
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

        <View style={[styles.filterBar, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={() => setFilterOpen(true)}
            style={[
              styles.filterBtn,
              {
                borderColor: filtering ? colors.primary : colors.border,
                backgroundColor: filtering ? colors.primarySoft : colors.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('topics.filter')}
          >
            <Icon name="sliders" size={14} color={filtering ? colors.primary : colors.textMuted} />
            <T variant="small" weight="medium" color={filtering ? colors.primary : colors.text}>
              {t('topics.filter')}
            </T>
            {activeParts.length > 0 ? (
              <View style={[styles.filterCount, { backgroundColor: colors.primary }]}>
                <T variant="tiny" weight="semibold" color={colors.onPrimary}>
                  {latinDigits(String(activeParts.length))}
                </T>
              </View>
            ) : null}
          </Pressable>
          <T variant="tiny" color={colors.textMuted} style={[ARABIC, { flex: 1 }]} numberOfLines={1}>
            {activeParts.length ? activeParts.join(' · ') : t('topics.allTopics')}
          </T>
          {activeParts.length > 0 ? (
            <Pressable onPress={clearFilters} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('topics.clearFilters')}>
              <Icon name="close" size={14} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {filtering ? (
        <SectionList
          sections={sections}
          keyExtractor={(topic) => topic.id}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24) }}
          ListHeaderComponent={
            <View style={{ paddingBottom: space(1) }}>
              <SectionHeader
                title={`${searching ? t('topics.results') : t('topics.filtered')} · ${latinDigits(
                  String(matches.length),
                )} · ${latinDigits(String(sections.length))} ${t('topics.surahUnit')}`}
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
          renderSectionHeader={({ section }) => (
            <View
              style={[
                styles.sectionHead,
                { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                <T variant="tiny" weight="semibold" color={colors.primary}>
                  {latinDigits(String(section.number))}
                </T>
              </View>
              <T variant="small" weight="semibold" style={[ARABIC, { flex: 1 }]} numberOfLines={1}>
                {section.name}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('topics.topicCount').replace('{count}', latinDigits(String(section.data.length)))}
              </T>
            </View>
          )}
          renderItem={({ item, section }) => renderTopic(item, section.number)}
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
            <View style={{ gap: space(2), paddingBottom: space(2) }}>
              <Card>
                <View style={{ gap: space(2) }}>
                  <View style={[styles.headerRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <T variant="small" weight="medium" style={{ flex: 1 }}>
                      {t('topics.families')}
                    </T>
                    <T variant="tiny" color={colors.textFaint}>
                      {`${latinDigits(String(TOPIC_FAMILIES.length))} · ${latinDigits(String(categoryCount))}`}
                    </T>
                  </View>
                  <T variant="tiny" color={colors.textFaint}>
                    {t('topics.legendHint')}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={ARABIC}>
                    {`${t('topics.source')}: ${TOPIC_SOURCE.book} — ${TOPIC_SOURCE.publisher}`}
                  </T>
                </View>
              </Card>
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

      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('topics.filter')}
        footer={
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
            {activeParts.length > 0 ? (
              <Button label={t('topics.clearFilters')} variant="ghost" onPress={clearFilters} style={{ flex: 1 }} />
            ) : null}
            <Button
              label={t('topics.showTopics').replace('{count}', latinDigits(String(matches.length)))}
              onPress={() => setFilterOpen(false)}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        {/* Each family expands in place to show its categories, so picking a
            family never sends the reader hunting further down the sheet. */}
        <View style={{ gap: space(2) }}>
          <SectionHeader title={t('topics.families')} />
          <FilterRow
            label={t('topics.allFamilies')}
            color={colors.primary}
            count={TOPIC_COUNT}
            active={!family}
            onPress={() => chooseFamily(null)}
          />
          {TOPIC_FAMILIES.map((entry) => {
            const active = family === entry.family;
            return (
              <View key={entry.family} style={{ gap: space(2) }}>
                <FilterRow
                  label={entry.family}
                  color={entry.family_color}
                  count={TOPIC_FAMILY_COUNTS.get(entry.family) ?? 0}
                  active={active}
                  onPress={() => chooseFamily(active ? null : entry.family)}
                />
                {active ? (
                  <View
                    style={[
                      styles.categoryGroup,
                      {
                        borderColor: colors.border,
                        flexDirection: rtl ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <View style={[styles.categoryRail, { backgroundColor: entry.family_color }]} />
                    <View style={{ flex: 1, gap: space(2) }}>
                      <T variant="tiny" weight="medium" color={colors.textFaint} style={ARABIC}>
                        {t('topics.category')}
                      </T>
                      <FilterRow
                        label={t('topics.allCategories')}
                        color={entry.family_color}
                        count={TOPIC_FAMILY_COUNTS.get(entry.family) ?? 0}
                        active={!category}
                        onPress={() => chooseCategory(null)}
                      />
                      {entry.categories.map((item) => (
                        <FilterRow
                          key={item.category}
                          label={item.category}
                          color={item.category_color}
                          count={TOPIC_CATEGORY_COUNTS.get(item.category) ?? 0}
                          active={category === item.category}
                          onPress={() => chooseCategory(category === item.category ? null : item.category)}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </Sheet>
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
  filterBar: { alignItems: 'center', gap: space(2) },
  filterBtn: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space(3),
    height: 34,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  filterCount: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  categoryGroup: {
    gap: space(2),
    padding: space(2),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
  },
  categoryRail: { width: 3, borderRadius: 2 },
  headerRow: { alignItems: 'center', gap: space(2) },
  sectionHead: {
    alignItems: 'center',
    gap: space(2),
    paddingTop: space(4),
    paddingBottom: space(2),
    marginBottom: space(1),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  surahRow: { alignItems: 'center', gap: space(3) },
  num: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  topicRow: { alignItems: 'center', gap: space(3) },
  colorBar: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
});
