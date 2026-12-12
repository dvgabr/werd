import React from 'react';
import { View } from 'react-native';
import Constants from 'expo-constants';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { space } from '../../src/theme';

export default function AboutScreen() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const sources = [
    t('about.sources.adhkar'),
    t('about.sources.hadith'),
    t('about.sources.tafsir'),
    t('about.sources.hijri'),
    t('about.sources.prayer'),
  ];

  return (
    <Screen>
      <PageHeader title={t('profile.about')} subtitle={`${t('profile.version')} ${version}`} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card>
          <View style={[{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }]}>
            <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="mosque" size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="title" weight="semibold">
                {t('app.name')}
              </T>
              <T variant="tiny" color={colors.textFaint}>
                {t('app.tagline')}
              </T>
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('about.sources')} />
          <Card style={{ gap: space(2.5) }}>
            {sources.map((s) => (
              <View key={s} style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2), alignItems: 'flex-start' }}>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.sage, marginTop: 7 }} />
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {s}
                </T>
              </View>
            ))}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('about.privacy')} />
          <Card>
            <T variant="small" color={colors.textMuted} style={{ lineHeight: 22 }}>
              {t('about.privacyBody')}
            </T>
          </Card>
        </View>
      </View>
    </Screen>
  );
}
