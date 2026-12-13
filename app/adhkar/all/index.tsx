import { Field } from '../../../src/components/controls';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Icon } from '../../../src/components/Icon';
import { Card, PageHeader, Screen } from '../../../src/components/layout';
import { minTouch, radius, space } from '../../../src/theme';
import { HISN_CHAPTERS, searchHisnChapters } from '../../../src/data/hisn';

/** The bundled text is Arabic, so it keeps RTL even when the UI is English. */
const ARABIC = { writingDirection: 'rtl' as const, textAlign: 'right' as const };

export default function AllAdhkarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const [query, setQuery] = useState('');
  const chapters = useMemo(() => searchHisnChapters(query), [query]);
  const subtitle = t('adhkar.allSubtitle').replace('{count}', String(HISN_CHAPTERS.length));

  return (
    <Screen scroll={false}>
      <PageHeader title={t('adhkar.allTitle')} subtitle={subtitle} />
      <View style={{ paddingHorizontal: space(4), paddingBottom: space(3) }}>
        <View
          style={[
            styles.search,
            { backgroundColor: colors.surface, borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <Icon name="search" size={16} color={colors.textFaint} />
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder={t('adhkar.hisnSearch')}
            placeholderTextColor={colors.textFaint}
            style={[styles.input, { color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            accessibilityLabel={t('adhkar.hisnSearch')}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} style={styles.clear} accessibilityRole="button" accessibilityLabel={t('adhkar.hisnClear')}>
              <Icon name="close" size={14} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <FlatList
        data={chapters}
        keyExtractor={(chapter) => chapter.id}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24), gap: space(2) }}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        ListEmptyComponent={
          <Card>
            <T variant="small" color={colors.textMuted} align="center">
              {t('adhkar.hisnEmpty')}
            </T>
          </Card>
        }
        renderItem={({ item: chapter }) => (
          <Pressable onPress={() => router.push(`/adhkar/all/${chapter.id}`)}>
            <Card padded={false} style={{ padding: space(3) }}>
              <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                  <T variant="tiny" weight="semibold" color={colors.primary}>
                    {String(chapter.number)}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium" style={ARABIC}>
                    {chapter.title}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {t('adhkar.hisnEntries').replace('{count}', String(chapter.entries.length))}
                  </T>
                </View>
                <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { alignItems: 'center', gap: space(2), paddingHorizontal: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minWidth: 0, borderWidth: 0 },
  clear: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  row: { alignItems: 'center', gap: space(3) },
  num: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
