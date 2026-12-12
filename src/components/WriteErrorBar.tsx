import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { useStore } from '../store';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { radius, space } from '../theme';

const TAB_ROUTES = new Set(['/', '/worship', '/adhkar', '/progress', '/profile']);

/**
 * Shown when a local write did not land. It says so plainly, keeps the failed
 * change queued, and offers a retry, so a saved tap can never silently disappear.
 */
export function WriteErrorBar() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const writeError = useStore((s) => s.writeError);
  const retry = useStore((s) => s.retryPendingWrites);
  const dismiss = useStore((s) => s.dismissWriteError);

  if (!writeError) return null;

  const message =
    writeError === 'WRITE_DISK_FULL' ? t('write.diskFull') : writeError === 'WRITE_BUSY' ? t('write.busy') : t('write.failed');

  return (
    <View
      style={[
        styles.wrap,
        { bottom: insets.bottom + (TAB_ROUTES.has(pathname) ? 78 : 24), flexDirection: rtl ? 'row-reverse' : 'row' },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.bar, { backgroundColor: colors.warning ?? '#8A5A00' }]}>
        <Icon name="bell" size={14} color={colors.bg} />
        <T variant="small" color={colors.bg} style={{ flex: 1 }} numberOfLines={2}>
          {message}
        </T>
        <Pressable onPress={() => retry()} hitSlop={8} accessibilityRole="button">
          <T variant="small" color={colors.bg} weight="semibold">
            {t('write.retry')}
          </T>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.close')}>
          <Icon name="close" size={14} color={colors.bg} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space(4), right: space(4), zIndex: 40 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space(2), borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2) },
});
