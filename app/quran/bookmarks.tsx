import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { latinDigits } from '../../src/lib/format';
import { quranProvider, surahDisplayName } from '../../src/content';

export default function QuranBookmarksScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);

  const rows = useMemo(
    () =>
      bookmarks
        .filter((b) => b.contentType === 'quran')
        .map((b) => {
          const [surahNo, ayahNo] = b.reference.split(':').map(Number);
          const surah = quranProvider.surah(surahNo);
          const ayah = quranProvider.ayah(surahNo, ayahNo);
          return { bookmark: b, surah, ayah, surahNo, ayahNo };
        })
        .filter((r) => r.surah && r.ayah),
    [bookmarks],
  );

  return (
    <Screen>
      <PageHeader title={t('quran.bookmarks')} subtitle={`${latinDigits(String(rows.length))}`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) }} showsVerticalScrollIndicator={false}>
        {rows.length === 0 ? (
          <Card>
            <T variant="small" color={colors.textMuted} align="center">
              {lang === 'ar' ? 'لسه مفيش علامات على الآيات. من قارئ السورة، اضغط على آية واختار «علامة على الآية».' : 'No ayah bookmarks yet. In the surah reader, tap an ayah and choose “Bookmark this ayah”.'}
            </T>
          </Card>
        ) : (
          rows.map((r) => (
            <Card key={r.bookmark.id}>
              <Pressable
                onPress={() => router.push(`/quran/${r.surahNo}`)}
                style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
              >
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium">
                    {`${r.surah ? surahDisplayName(r.surah.name) : ''} · ${t('quran.ayah')} ${latinDigits(String(r.ayahNo))}`}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {`${t('quran.page')} ${latinDigits(String(r.ayah?.page ?? 1))} · ${t('mushaf.juz')} ${latinDigits(String(r.ayah?.juz ?? 1))}`}
                  </T>
                </View>
                <Pressable
                  onPress={() => toggleBookmark('quran', r.bookmark.reference).catch(() => {})}
                  hitSlop={8}
                  style={[styles.remove, { borderColor: colors.border }]}
                >
                  <Icon name="trash" size={14} color={colors.textFaint} />
                </Pressable>
              </Pressable>
              <T variant="quran" color={colors.text} style={{ marginTop: space(3) }} numberOfLines={2}>
                {r.ayah?.text ?? ''}
              </T>
              {r.bookmark.notes ? (
                <T variant="tiny" color={colors.textMuted} style={{ marginTop: space(2) }}>
                  {r.bookmark.notes}
                </T>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  remove: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
