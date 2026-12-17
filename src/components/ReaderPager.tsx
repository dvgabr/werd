import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon } from './Icon';
import { minTouch, radius, space } from '../theme';
import { latinDigits } from '../lib/format';
import { swipeTarget } from '../lib/reader-swipe';

/**
 * The navigation row shared by the tafsir and hadith readers: the position on its
 * own line, then the two arrows centred, pinned under the content and clear of
 * the device navigation bar. Both readers draw it from here so they cannot drift
 * apart, and each passes its own middle control when it has one.
 */
export function ReaderPager({
  position,
  total,
  canPrev,
  canNext,
  onPrev,
  onNext,
  bottomInset,
  prevLabel,
  nextLabel,
  center,
}: {
  position: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** The device's bottom safe area, so the row clears the navigation bar. */
  bottomInset: number;
  prevLabel: string;
  nextLabel: string;
  /** An optional control between the arrows, such as the read pill. */
  center?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View
      style={[
        styles.bar,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.bg,
          paddingBottom: bottomInset + space(2),
        },
      ]}
    >
      <T variant="tiny" color={colors.textFaint} style={styles.number}>
        {`${latinDigits(String(position))} / ${latinDigits(String(total))}`}
      </T>
      <View
        style={[
          styles.row,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
          center ? null : styles.rowCentred,
        ]}
      >
        <Pressable
          onPress={onPrev}
          disabled={!canPrev}
          accessibilityRole="button"
          accessibilityLabel={prevLabel}
          style={[styles.navIcon, { borderColor: colors.border, backgroundColor: colors.surface, opacity: canPrev ? 1 : 0.4 }]}
        >
          <Icon name="chevron" size={18} color={colors.text} flip={!rtl} />
        </Pressable>
        {center ? <View style={styles.center}>{center}</View> : null}
        <Pressable
          onPress={onNext}
          disabled={!canNext}
          accessibilityRole="button"
          accessibilityLabel={nextLabel}
          style={[styles.navIcon, { borderColor: colors.primary, backgroundColor: colors.primary, opacity: canNext ? 1 : 0.4 }]}
        >
          <Icon name="chevron" size={18} color={colors.onPrimary} flip={rtl} />
        </Pressable>
      </View>
    </View>
  );
}


/**
 * The swipe layer the tafsir and hadith readers share. It sits around the
 * scrolling content, follows the finger horizontally, and hands the turn to the
 * same onNext/onPrev the arrows call — so the arrows, the counter and the swipe
 * can never disagree. A drag that is mostly vertical is left to the ScrollView;
 * at the first and last entry the content simply springs back.
 */
export function ReaderSwipe({
  children,
  canPrev,
  canNext,
  onPrev,
  onNext,
  enabled = true,
}: {
  children: React.ReactNode;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  enabled?: boolean;
}) {
  const { rtl } = useI18n();
  const { width } = useWindowDimensions();
  const shift = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      sub?.remove?.();
    };
  }, []);

  // The responder is built once, so it reads the current props through a ref
  // instead of capturing the first render's callbacks.
  const latest = useRef({ canPrev, canNext, onPrev, onNext, width, rtl, reduceMotion, enabled });
  latest.current = { canPrev, canNext, onPrev, onNext, width, rtl, reduceMotion, enabled };

  const settle = () => Animated.spring(shift, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => latest.current.enabled && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_, g) => {
        shift.setValue(g.dx);
      },
      onPanResponderRelease: (_, g) => {
        const now = latest.current;
        const target = swipeTarget({ dx: g.dx, dy: g.dy, rtl: now.rtl, width: now.width, canPrev: now.canPrev, canNext: now.canNext, vx: g.vx });
        if (!target) {
          settle();
          return;
        }
        const run = target === 'next' ? now.onNext : now.onPrev;
        if (now.reduceMotion) {
          shift.setValue(0);
          run();
          return;
        }
        // Slide the page out the way the finger was going, then turn it.
        const out = Math.sign(g.dx) * now.width;
        Animated.timing(shift, { toValue: out, duration: 150, useNativeDriver: true }).start(() => {
          run();
          shift.setValue(0);
        });
      },
      onPanResponderTerminate: settle,
    }),
  ).current;

  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: shift }] }}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space(2),
    paddingHorizontal: space(4),
    gap: space(2),
  },
  number: { writingDirection: 'ltr', alignSelf: 'center' },
  row: { alignItems: 'center', gap: space(3) },
  rowCentred: { justifyContent: 'center' },
  center: { flex: 1 },
  navIcon: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
