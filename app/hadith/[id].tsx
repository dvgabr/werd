import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Screen, PageHeader } from '../../src/components/layout';
import { HadithReaderCard } from '../../src/features/hadith/HadithReaderCard';
import { ReaderPager, ReaderSwipe } from '../../src/components/ReaderPager';
import { ReaderTextControls, useReaderText } from '../../src/components/ReaderTextControls';
import { minTouch, radius, space } from '../../src/theme';
import { useNawawi } from '../../src/content/use-nawawi';
import { ensureNawawiLoaded } from '../../src/content/nawawi';
import { latinDigits } from '../../src/lib/format';
import { nextAfterRead } from '../../src/lib/reading-advance';

export default function HadithDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  // The same reading size and alignment every other reader uses, changed from the
  // same header control — so the hadith reader needs no settings of its own.
  const reading = useReaderText();
  const hadithReads = useStore((s) => s.hadithReads);
  const markHadithRead = useStore((s) => s.markHadithRead);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The text is downloaded, so a direct link opens as soon as it is on the device.
  const nawawi = useNawawi();
  const all = nawawi.items;
  const index = all.findIndex((h) => h.id === params.id);
  const item = index >= 0 ? all[index] : null;
  const read = useMemo(() => hadithReads.filter((r) => r.hadithId === params.id).length, [hadithReads, params.id]);

  if (!item) {
    const pending = nawawi.status !== 'missing';
    return (
      <Screen scroll={false}>
        <PageHeader title={t('hadith.title')} subtitle={t('hadith.subtitle')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8), gap: space(4) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {pending
              ? t('hadith.loadingText')
              : lang === 'ar'
                ? 'هذا الحديث يحتاج تحميل الأربعين النووية أولًا.'
                : 'This hadith needs the Forty Hadith downloaded first.'}
          </T>
          {pending ? null : (
            <Pressable onPress={() => void ensureNawawiLoaded()} accessibilityRole="button">
              <T variant="body" weight="semibold" color={colors.primary} align="center">
                {t('works.retry')}
              </T>
            </Pressable>
          )}
        </View>
      </Screen>
    );
  }

  const prev = index > 0 ? all[index - 1] : null;
  const next = index < all.length - 1 ? all[index + 1] : null;

  // The copied text carries its source, so a hadith pasted somewhere else still
  // says where it came from.
  const shareText = [item.text, `— ${item.source}`].join('\n\n');
  const copyHadith = () => {
    void Clipboard.setStringAsync(shareText)
      .then(() => {
        setCopied(true);
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };
  const shareHadith = () => {
    void Share.share({ title: item.source, message: shareText }).catch(() => {});
  };

  // Marking it read moves on to the next hadith, the way the tafsir reader moves
  // to the next ayah, and the last hadith leaves him on the page he is reading.
  const markReadAndAdvance = () => {
    const target = nextAfterRead(index + 1, all.length);
    markHadithRead(item.id)
      .catch((e) => console.warn('[hadith] mark failed', e))
      .finally(() => {
        if (target !== index + 1) router.replace(`/hadith/${all[target - 1].id}`);
      });
  };

  return (
    <Screen scroll={false}>
      <PageHeader
        title={t('hadith.title')}
        subtitle={item.source}
        actions={<ReaderTextControls preview={item.text.slice(0, 120)} />}
      />
      <ReaderSwipe
        canPrev={!!prev}
        canNext={!!next}
        onPrev={() => prev && router.replace(`/hadith/${prev.id}`)}
        onNext={() => next && router.replace(`/hadith/${next.id}`)}
      >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(4), gap: space(3) }}
        showsVerticalScrollIndicator={false}
      >
        <HadithReaderCard
          text={item.text}
          reference={`${t('adhkar.source')}: ${item.source}`}
          onCopy={copyHadith}
          onShare={shareHadith}
          copied={copied}
          fontSize={reading.size}
          lineHeight={reading.lineHeight}
          textAlign={reading.textAlign}
        />
      </ScrollView>
      </ReaderSwipe>
      <ReaderPager
        position={index + 1}
        total={all.length}
        canPrev={!!prev}
        canNext={!!next}
        onPrev={() => prev && router.replace(`/hadith/${prev.id}`)}
        onNext={() => next && router.replace(`/hadith/${next.id}`)}
        bottomInset={insets.bottom}
        prevLabel={t('hadithReader.prev')}
        nextLabel={t('hadithReader.next')}
        center={
          <Pressable
            onPress={markReadAndAdvance}
            style={[
              styles.readPill,
              {
                borderColor: read > 0 ? colors.primary : colors.border,
                backgroundColor: read > 0 ? colors.primary : colors.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('hadith.markRead')}
          >
            <Icon name="check" size={14} color={read > 0 ? colors.onPrimary : colors.primary} strokeWidth={2.6} />
            <T variant="small" weight="medium" color={read > 0 ? colors.onPrimary : colors.primary}>
              {read > 0 ? `${t('hadith.markRead')} · ${latinDigits(String(read))}` : t('hadith.markRead')}
            </T>
          </Pressable>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  readPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    minHeight: minTouch,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space(3),
  },
});
