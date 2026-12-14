import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../../../src/theme/useTheme';
import { useI18n } from '../../../src/i18n';
import { T } from '../../../src/components/Text';
import { Card, PageHeader, Screen } from '../../../src/components/layout';
import { radius, space } from '../../../src/theme';
import { num } from '../../../src/lib/format';
import { libraryItem } from '../../../src/data/library';
import { loadHadithEdition, type HadithEdition } from '../../../src/lib/hadith-data';

/**
 * Reads a hadith book that was downloaded from the library. The book is read
 * from the stored copy only, so it works with no connection; when nothing is
 * installed the screen says so instead of showing an empty list.
 */
export default function HadithBookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [book, setBook] = useState<HadithEdition | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    void (async () => {
      const loaded = id ? await loadHadithEdition(id) : null;
      if (!alive) return;
      setBook(loaded);
      setState(loaded ? 'ready' : 'missing');
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const rows = useMemo(() => {
    if (!book) return [];
    const needle = query.trim();
    if (!needle) return book.hadiths;
    return book.hadiths.filter((row) => row.text.includes(needle) || row.section.includes(needle));
  }, [book, query]);

  const title = (id && libraryItem(id)?.title) || book?.name || '';

  return (
    <Screen>
      <PageHeader
        title={title}
        subtitle={state === 'ready' && book ? `${num(book.hadiths.length, lang)} ${t('hadithReader.count')}` : undefined}
      />
      {state === 'missing' ? (
        <Card>
          <T variant="small" weight="semibold">{t('hadithReader.missingTitle')}</T>
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('hadithReader.missingBody')}
          </T>
        </Card>
      ) : null}
      {state === 'ready' ? (
        <>
          <Card>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('hadithReader.search')}
              placeholderTextColor={colors.textFaint}
              style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
            />
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
              {`${num(rows.length, lang)} / ${num(book?.hadiths.length ?? 0, lang)}`}
            </T>
          </Card>
          <FlatList
            data={rows}
            keyExtractor={(row) => `${row.number}-${row.text.slice(0, 12)}`}
            renderItem={({ item }) => (
              <Card>
                <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.num, { backgroundColor: colors.primarySoft }]}>
                    <T variant="tiny" weight="semibold" color={colors.primary}>{num(item.number, lang)}</T>
                  </View>
                  {item.section ? (
                    <T variant="tiny" color={colors.textMuted} style={{ flex: 1 }}>{item.section}</T>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                </View>
                <T variant="small" style={{ marginTop: space(2), textAlign: rtl ? 'right' : 'left', lineHeight: 26 }}>
                  {item.text}
                </T>
              </Card>
            )}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { height: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3) },
  head: { alignItems: 'center', gap: space(2) },
  num: { minWidth: 30, height: 26, paddingHorizontal: space(2), borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
