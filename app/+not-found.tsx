import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { Button } from '../src/components/controls';
import { EmptyState, Screen } from '../src/components/layout';
import { space } from '../src/theme';

/**
 * Catch-all for a route that no longer exists (stale notification, old deep
 * link, typo). Without this screen expo-router shows its developer-facing
 * "Unmatched Route" page and the user has no way back.
 */
export default function NotFound() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();

  return (
    <Screen scroll={false}>
      <View style={[styles.body, { backgroundColor: colors.bg }]}>
        <EmptyState icon="info" title={t('notFound.title')} body={t('notFound.body')} />
        <Button label={t('notFound.home')} onPress={() => router.replace('/(tabs)')} style={styles.button} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: space(6) },
  button: { marginTop: space(2) },
});
