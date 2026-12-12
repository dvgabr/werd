import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { radius, space } from '../theme';

/**
 * In-app splash. Covers the first paint while fonts and the local database load,
 * so the app never flashes an empty screen, then fades out into Today.
 */
export function Splash({ ready, error, onDone }: { ready: boolean; error?: string | null; onDone: () => void }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  const fade = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const mark = useRef(new Animated.Value(0.82)).current;
  const line = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(lift, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(mark, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }),
      Animated.timing(line, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]).start();
  }, [fade, lift, mark, line]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      Animated.timing(out, { toValue: 0, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(
        ({ finished }) => {
          if (finished) onDone();
        },
      );
    }, 220);
    return () => clearTimeout(timer);
  }, [ready, out, onDone]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.wrap,
        { backgroundColor: colors.bg, opacity: out, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
      accessibilityLabel={t('app.name')}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          opacity: fade,
          transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <Animated.View
          style={[styles.mark, { backgroundColor: colors.primarySoft, transform: [{ scale: mark }] }]}
        >
          <Icon name="mosque" size={38} color={colors.primary} />
        </Animated.View>
        <T variant="display" style={{ marginTop: space(4) }}>
          {t('app.name')}
        </T>
        <T variant="small" color={colors.textMuted} style={{ marginTop: space(1) }}>
          {error ? error : t('app.tagline')}
        </T>
      </Animated.View>

      <View style={styles.foot}>
        <View style={[styles.track, { backgroundColor: colors.primarySoft }]}>
          <Animated.View
            style={[
              styles.fill,
              {
                backgroundColor: colors.primary,
                width: line.interpolate({ inputRange: [0, 1], outputRange: ['8%', '100%'] }),
              },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  mark: {
    width: 78,
    height: 78,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { position: 'absolute', bottom: space(16), left: 0, right: 0, alignItems: 'center' },
  track: { width: 96, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});
