import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Segmented } from '../../src/components/controls';
import { radius, space } from '../../src/theme';

export default function AppearanceSettings() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);

  return (
    <Screen>
      <PageHeader title={t('profile.theme')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <View>
          <SectionHeader title={t('profile.language')} />
          <View style={[styles.langRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {(['ar', 'en'] as const).map((l) => {
              const on = settings.lang === l;
              return (
                <Pressable
                  key={l}
                  onPress={() => updateSettings({ lang: l })}
                  style={[styles.langCard, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }]}
                >
                  <T variant="title" weight="semibold" color={on ? colors.primary : colors.text}>
                    {l === 'ar' ? 'العربية' : 'English'}
                  </T>
                  <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>
                    {l === 'ar' ? 'RTL' : 'LTR'}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View>
          <SectionHeader title={t('profile.theme')} />
          <Card>
            <Segmented
              options={[
                { key: 'light', label: t('onb.themeLight') },
                { key: 'dark', label: t('onb.themeDark') },
                { key: 'system', label: t('onb.themeSystem') },
              ]}
              value={settings.theme}
              onChange={(v) => updateSettings({ theme: v })}
            />
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  langRow: { gap: space(3), paddingHorizontal: space(1) },
  langCard: { flex: 1, padding: space(4), borderRadius: radius.md, borderWidth: 1 },
});
