import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { hadithProvider } from '../../src/content';
import { latinDigits } from '../../src/lib/format';

export default function HadithDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const hadithReads = useStore((s) => s.hadithReads);
  const markHadithRead = useStore((s) => s.markHadithRead);

  const all = hadithProvider.all();
  const index = all.findIndex((h) => h.id === params.id);
  const item = index >= 0 ? all[index] : null;
  const read = useMemo(() => hadithReads.filter((r) => r.hadithId === params.id).length, [hadithReads, params.id]);
  const bookmarked = bookmarks.find((b) => b.contentType === 'hadith' && b.reference === params.id) ?? null;

  if (!item) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <PageHeader title={t('hadith.title')} subtitle={t('hadith.subtitle')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {lang === 'ar' ? 'هذا الحديث غير متاح.' : 'This hadith is not available.'}
          </T>
        </View>
      </View>
    );
  }

  const prev = index > 0 ? all[index - 1] : null;
  const next = index < all.length - 1 ? all[index + 1] : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader title={t('hadith.title')} subtitle={item.source} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }} showsVerticalScrollIndicator={false}>
        <Card>
          <T variant="quran" style={{ lineHeight: 42 }}>
            {item.text}
          </T>
          <View style={{ marginTop: space(4), gap: space(2) }}>
            <T variant="tiny" color={colors.textFaint}>{`${t('hadith.collection')}: ${item.source}`}</T>
            <T variant="tiny" color={colors.textFaint}>{`${hadithProvider.source.nameAr} · ${hadithProvider.source.version}`}</T>
          </View>
        </Card>

        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
          <Pressable
            onPress={() => markHadithRead(item.id).catch((e) => console.warn('[hadith] mark failed', e))}
            style={[styles.action, { flex: 1, backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Icon name="check" size={15} color={colors.onPrimary} />
            <T variant="small" weight="medium" color={colors.onPrimary}>
              {read > 0 ? `${t('hadith.markRead')} · ${latinDigits(String(read))}` : t('hadith.markRead')}
            </T>
          </Pressable>
          <Pressable
            onPress={() => toggleBookmark('hadith', item.id).catch(() => {})}
            style={[styles.action, { flex: 1, borderColor: bookmarked ? colors.primary : colors.border, backgroundColor: bookmarked ? colors.primarySoft : colors.surface }]}
          >
            <Icon name="star" size={15} color={bookmarked ? colors.primary : colors.textFaint} />
            <T variant="small" color={bookmarked ? colors.primary : colors.text}>
              {t('hadith.fav')}
            </T>
          </Pressable>
        </View>

        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
          <Pressable
            disabled={!prev}
            onPress={() => prev && router.replace(`/hadith/${prev.id}`)}
            style={[styles.navBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.surface, opacity: prev ? 1 : 0.4 }]}
          >
            <Icon name="chevron" size={15} color={colors.text} flip={!rtl} />
            <T variant="small" color={colors.text}>
              {lang === 'ar' ? 'السابق' : 'Previous'}
            </T>
          </Pressable>
          <Pressable
            disabled={!next}
            onPress={() => next && router.replace(`/hadith/${next.id}`)}
            style={[styles.navBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.surface, opacity: next ? 1 : 0.4 }]}
          >
            <T variant="small" color={colors.text}>
              {lang === 'ar' ? 'التالي' : 'Next'}
            </T>
            <Icon name="chevron" size={15} color={colors.text} flip={rtl} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  navBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
