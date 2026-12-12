import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Segmented, Stepper } from '../../src/components/controls';
import { space } from '../../src/theme';

export default function GoalsSettings() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);

  return (
    <Screen>
      <PageHeader title={t('profile.goals')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <View>
          <SectionHeader title={t('profile.quranGoal')} />
          <Card>
            <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="body" style={{ flex: 1 }}>
                {t('profile.quranGoal')}
              </T>
              <Stepper
                value={settings.quranGoal}
                min={1}
                max={settings.quranUnit === 'verses' ? 300 : settings.quranUnit === 'minutes' ? 240 : 60}
                step={settings.quranUnit === 'minutes' ? 5 : 1}
                onChange={(v) => updateSettings({ quranGoal: v })}
              />
            </View>
            <View style={{ marginTop: space(3) }}>
              <Segmented
                options={[
                  { key: 'pages', label: t('unit.pages') },
                  { key: 'verses', label: t('unit.verses') },
                  { key: 'minutes', label: t('unit.minutes') },
                ]}
                value={settings.quranUnit}
                onChange={(v) => updateSettings({ quranUnit: v })}
              />
            </View>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.dhikrTarget')} />
          <Card>
            <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="body" style={{ flex: 1 }}>
                {t('profile.dhikrTarget')}
              </T>
              <Stepper value={settings.dailyDhikrTarget} min={10} max={1000} step={10} onChange={(v) => updateSettings({ dailyDhikrTarget: v })} />
            </View>
          </Card>
        </View>

        <T variant="tiny" color={colors.textFaint}>
          {t('goals.note')}
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3) },
});
