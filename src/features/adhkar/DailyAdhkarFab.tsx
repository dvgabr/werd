import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { radius, shadows, space } from '../../theme';
import { useAnimatedValue } from '../../hooks/useAnimatedValue';
import { DAY_ADHKAR_ITEMS } from '../../data/day-adhkar';

/** The home tab shows the tab bar, so the button has to sit above it. */
const TAB_BAR_CLEARANCE = 78;

/** One distinct accent per daily adhkar card, so neighbouring tiles stand apart. */
const TILE_ACCENTS = [
  '#0F766E',
  '#2563A6',
  '#4F46B8',
  '#7C3AAE',
  '#A63D8C',
  '#B83B5E',
  '#B83A3A',
  '#B55A1F',
  '#9A7514',
  '#6B8F1F',
  '#2F8A4C',
  '#3F8F6A',
  '#1C7E8C',
  '#2E72A8',
  '#6D4FC4',
  '#A33F9C',
  '#8A5A3C',
  '#5C6B82',
  '#3D7A5A',
  '#8B4A6B',
  '#D1495B',
];

const ACCENT_BY_ITEM = new Map(
  DAY_ADHKAR_ITEMS.map((item, index) => [item.id, TILE_ACCENTS[index % TILE_ACCENTS.length]]),
);

/**
 * The app-wide floating shortcut: a sheet listing the adhkar of an ordinary day
 * in the order they come up, laid out as a grid, each opening its own reader
 * screen. It lives at the root layout so it stays reachable on every screen.
 */
export function DailyAdhkarFab() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [open, setOpen] = useState(false);

  // A slow, repeating bounce draws the eye to the shortcut without moving it
  // out of reach: the icon hops up and settles back, then rests for a moment.
  const bounce = useAnimatedValue(0);
  useEffect(() => {
    if (pathname !== '/') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bounce, {
          toValue: 0,
          duration: 620,
          easing: Easing.bounce,
          useNativeDriver: true,
        }),
        Animated.delay(1600),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bounce, pathname]);

  // The shortcut belongs to the home screen only; the rest of the app keeps
  // its content clear of it.
  if (pathname !== '/') return null;

  const openItem = (id: string) => {
    setOpen(false);
    router.push(`/adhkar/day/${id}`);
  };

  const bottom = insets.bottom + TAB_BAR_CLEARANCE;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('adhkar.dayOpen')}
        style={[
          styles.fab,
          shadows.floating,
          { backgroundColor: colors.primary, borderColor: colors.primary, bottom },
          rtl ? { left: space(4) } : { right: space(4) },
        ]}
      >
        <Animated.View
          style={{
            transform: [
              { translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
              { scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
            ],
          }}
        >
          <Icon name="beads" size={24} color={colors.onPrimary} />
        </Animated.View>
      </Pressable>

      <Sheet open={open} onClose={() => setOpen(false)} title={t('adhkar.dayTitle')}>
        <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row', paddingBottom: space(2) }]}>
          {DAY_ADHKAR_ITEMS.map((item) => {
            const title = lang === 'ar' ? item.titleAr : item.titleEn;
            const accent = ACCENT_BY_ITEM.get(item.id) ?? colors.primary;
            return (
              <Pressable
                key={item.id}
                onPress={() => openItem(item.id)}
                accessibilityRole="button"
                accessibilityLabel={title}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    borderColor: accent,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <View style={[styles.tileIcon, { backgroundColor: `${accent}22` }]}>
                  <Icon name={item.icon} size={26} color={accent} />
                </View>
                <T variant="tiny" weight="medium" align="center" style={styles.tileLabel}>
                  {title}
                </T>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    width: 44,
    height: 44,
    
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexWrap: 'wrap', gap: space(2) },
  tile: {
    width: '31.5%',
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    paddingVertical: space(2),
    paddingHorizontal: space(1.5),
    borderRadius: radius.md,
    borderWidth: 1,
  },
  tileIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 11, lineHeight: 15 },
});
