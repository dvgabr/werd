import React, { useEffect } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { useStore } from '../store';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { useAnimatedValue } from '../hooks/useAnimatedValue';
import { T } from './Text';
import { Icon } from './Icon';
import { radius, shadows, space } from '../theme';

const VISIBLE_MS = 6000;
/** Screens that show the tab bar; the bar sits above it there, and closer to the edge elsewhere. */
const TAB_ROUTES = new Set(['/', '/worship', '/adhkar', '/progress', '/profile']);
const TAB_BAR_CLEARANCE = 78;
const PLAIN_CLEARANCE = 24;

/** One-tap undo for the last logged action. Sits above the tab bar and fades itself out. */
export function UndoBar() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const undo = useStore((s) => s.undo);
  const undoId = undo?.id;
  const undoLast = useStore((s) => s.undoLast);
  const dismiss = useStore((s) => s.dismissUndo);

  const slide = useAnimatedValue(0);

  useEffect(() => {
    if (!undoId) return;
    Animated.timing(slide, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const timer = setTimeout(() => dismiss(), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [undoId, slide, dismiss]);

  if (!undo) return null;

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          bottom: insets.bottom + (TAB_ROUTES.has(pathname) ? TAB_BAR_CLEARANCE : PLAIN_CLEARANCE),
          opacity: slide,
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.bar, { backgroundColor: colors.text, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        <T variant="small" color={colors.bg} numberOfLines={1} style={{ flex: 1 }}>
          {undo.message}
        </T>
        <Pressable
          onPress={() => undoLast()}
          hitSlop={8}
          style={[styles.action, { backgroundColor: colors.primary }]}
          accessibilityRole="button"
          accessibilityLabel={t('common.undo')}
        >
          <Icon name="back" size={13} color={colors.onPrimary} />
          <T variant="tiny" weight="semibold" color={colors.onPrimary}>
            {t('common.undo')}
          </T>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space(4), right: space(4) },
  bar: {
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2.5),
    paddingHorizontal: space(3),
    borderRadius: radius.md,
    ...shadows.floating,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: space(3), paddingVertical: 6, borderRadius: radius.pill },
});
