import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, EmptyState, PageHeader, Screen } from '../../src/components/layout';
import { Pill } from '../../src/components/controls';
import { space } from '../../src/theme';
import { useInsights } from '../../src/hooks/useAnalytics';

export default function InsightsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { insights, loading } = useInsights();

  return (
    <Screen>
      <PageHeader title={t('analytics.insights.title')} subtitle={t('analytics.insights.subtitle')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <Card>
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          </Card>
        ) : insights.length === 0 ? (
          <Card>
            <EmptyState icon="chart" title={t('analytics.insights.empty')} body={t('analytics.insights.emptyBody')} />
          </Card>
        ) : (
          insights.map((insight) => (
            <Card key={insight.id}>
              <View style={styles.head}>
                <T variant="title" style={styles.grow}>
                  {t(insight.titleKey, insight.vars)}
                </T>
                <Pill label={t(`analytics.insights.confidence.${insight.confidence}`)} />
              </View>
              <T variant="small" muted style={styles.body}>
                {t(insight.bodyKey, insight.vars)}
              </T>
              <View style={styles.evidence}>
                <T variant="tiny" color={colors.textFaint}>
                  {t('analytics.insights.evidence')}
                </T>
                {insight.evidence.map((item) => (
                  <T key={`${insight.id}-${item.labelKey}`} variant="small" muted style={styles.numeric}>
                    {`${t(item.labelKey)}: ${item.value}`}
                  </T>
                ))}
              </View>
              {insight.actionKey ? (
                <T variant="small" style={styles.action}>
                  {t(insight.actionKey)}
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
  scroll: { paddingHorizontal: space(4), paddingBottom: space(10), gap: space(3) },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space(2) },
  grow: { flex: 1 },
  body: { marginTop: space(2) },
  evidence: { marginTop: space(3), gap: 2 },
  action: { marginTop: space(3) },
  numeric: { writingDirection: 'ltr' },
  center: { alignItems: 'center', paddingVertical: space(4) },
});
