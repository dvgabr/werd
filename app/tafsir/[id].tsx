import { TafsirReadingSettings, useTafsirReadingStyle } from '../../src/features/reading/TafsirReadingSettings';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, PageHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { tafsirProvider } from '../../src/content';
import { latinDigits } from '../../src/lib/format';
import { tafsirAyahLineHeight, tafsirAyahSize } from '../../src/lib/tafsir';

export default function TafsirReaderScreen() {
  const readingStyle = useTafsirReadingStyle();
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const tafsirReads = useStore((s) => s.tafsirReads);
  const markTafsirRead = useStore((s) => s.markTafsirRead);

  const all = tafsirProvider.all();
  const index = all.findIndex((x) => x.id === params.id);
  const item = index >= 0 ? all[index] : null;
  const readCount = useMemo(() => tafsirReads.filter((r) => r.tafsirId === params.id).length, [tafsirReads, params.id]);
  const bookmarked = bookmarks.find((b) => b.contentType === 'tafsir' && b.reference === params.id) ?? null;

  if (!item) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('tafsir.title')} subtitle={t('tafsir.subtitle')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {lang === 'ar' ? 'هذا التفسير غير متاح.' : 'This tafsir is not available.'}
          </T>
        </View>
      </Screen>
    );
  }

  const prev = index > 0 ? all[index - 1] : null;
  const next = index < all.length - 1 ? all[index + 1] : null;

  return (
    <Screen scroll={false}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <PageHeader title={item.ref} subtitle={item.surah} actions={<TafsirReadingSettings preview={item.text} />} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }} showsVerticalScrollIndicator={false}>
        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <T
            variant="quran"
            color={colors.primary}
            style={{
              textAlign: 'right',
              writingDirection: 'rtl',
              fontSize: tafsirAyahSize(readingStyle.fontSize),
              lineHeight: tafsirAyahLineHeight(readingStyle.fontSize),
            }}
          >
            {`${item.ayah} ﴿${latinDigits(String(item.numberInSurah))}﴾`}
          </T>
        </Card>
        <Card>
          <T variant="body" style={readingStyle}>
            {item.text}
          </T>
          <View style={{ marginTop: space(4) }}>
            <T variant="tiny" color={colors.textFaint}>{`${tafsirProvider.source.nameAr} · ${tafsirProvider.source.version}`}</T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
              {tafsirProvider.source.attribution}
            </T>
          </View>
        </Card>

        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
          <Pressable
            onPress={() => markTafsirRead(item.id).catch((e) => console.warn('[tafsir] mark failed', e))}
            style={[styles.action, { flex: 1, backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Icon name="check" size={15} color={colors.onPrimary} />
            <T variant="small" weight="medium" color={colors.onPrimary}>
              {readCount > 0 ? `${t('tafsir.markRead')} · ${latinDigits(String(readCount))}` : t('tafsir.markRead')}
            </T>
          </Pressable>
          <Pressable
            onPress={() => toggleBookmark('tafsir', item.id).catch(() => {})}
            style={[styles.action, { flex: 1, borderColor: bookmarked ? colors.primary : colors.border, backgroundColor: bookmarked ? colors.primarySoft : colors.surface }]}
          >
            <Icon name="star" size={15} color={bookmarked ? colors.primary : colors.textFaint} />
            <T variant="small" color={bookmarked ? colors.primary : colors.text}>
              {lang === 'ar' ? 'علامة' : 'Bookmark'}
            </T>
          </Pressable>
        </View>

        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
          <Pressable
            disabled={!prev}
            onPress={() => prev && router.replace(`/tafsir/${prev.id}`)}
            style={[styles.navBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: prev ? 1 : 0.4 }]}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={!rtl} />
            <T variant="small" color={colors.text}>{lang === 'ar' ? 'السابق' : 'Previous'}</T>
          </Pressable>
          <Pressable
            disabled={!next}
            onPress={() => next && router.replace(`/tafsir/${next.id}`)}
            style={[styles.navBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: next ? 1 : 0.4 }]}
          >
            <T variant="small" color={colors.text}>{lang === 'ar' ? 'التالي' : 'Next'}</T>
            <Icon name="chevron" size={15} color={colors.text} flip={rtl} />
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  navBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
