import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Button } from '../../src/components/controls';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { useStore, useSettings } from '../../src/store';
import {
  DEFAULT_FONT,
  DEFAULT_QURAN_FONT,
  FONT_OPTIONS,
  QURAN_FONT_OPTIONS,
  type FontKey,
  type QuranFontKey,
} from '../../src/theme/fonts';

const PREVIEW = 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ ١٢٣ — ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ';

/**
 * Typeface picker. The choice is saved the moment it is tapped and applies to
 * the whole app, because every text component reads it from settings.
 */
export default function FontsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t } = useI18n();
  const settings = useSettings((s) => s);
  const updateSettings = useStore((s) => s.updateSettings);

  const pick = (key: FontKey) => updateSettings({ fontFamily: key });
  const pickQuran = (key: QuranFontKey) => updateSettings({ quranFont: key });

  return (
    <Screen>
      <PageHeader title={t('fonts.title')} subtitle={t('fonts.subtitle')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <SectionHeader title={t('fonts.ui')} />
        {FONT_OPTIONS.map((option) => {
          const active = settings.fontFamily === option.key;
          return (
            <Pressable
              key={option.key}
              onPress={() => pick(option.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Card>
                <View style={styles.head}>
                  <T variant="body" weight="semibold" style={styles.grow}>
                    {t(option.labelKey)}
                  </T>
                  {active ? <Icon name="check" size={18} color={colors.primary} /> : null}
                </View>
                <T style={[styles.preview, { fontFamily: option.regular }]}>{PREVIEW}</T>
                <T variant="tiny" color={colors.textFaint}>
                  {`${option.source} · ${option.license}`}
                </T>
              </Card>
            </Pressable>
          );
        })}

        <SectionHeader title={t('fonts.quranSection')} />
        {QURAN_FONT_OPTIONS.map((option) => {
          const active = settings.quranFont === option.key;
          return (
            <Pressable
              key={option.key}
              onPress={() => pickQuran(option.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Card>
                <View style={styles.head}>
                  <T variant="body" weight="semibold" style={styles.grow}>
                    {t(option.labelKey)}
                  </T>
                  {active ? <Icon name="check" size={18} color={colors.primary} /> : null}
                </View>
                <T variant="quran" style={{ fontFamily: option.family }}>
                  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                </T>
              </Card>
            </Pressable>
          );
        })}

        <Card>
          <T variant="small" muted>
            {t('fonts.note')}
          </T>
          <View style={styles.resetRow}>
            <Button
              label={t('fonts.reset')}
              variant="ghost"
              onPress={() => updateSettings({ fontFamily: DEFAULT_FONT, quranFont: DEFAULT_QURAN_FONT })}
            />
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2), marginBottom: space(2) },
  grow: { flex: 1 },
  preview: { fontSize: 19, lineHeight: 34, marginBottom: space(2), borderRadius: radius.sm },
  resetRow: { marginTop: space(3) },
});
