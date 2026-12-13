import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme/useTheme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Progress around a circle, with an optional badge pinned to the leading tip of
 * the stroke. Passing `resetOnComplete` fills the ring to the end, holds it for a
 * moment, then empties it so the next round starts from a clean circle.
 */
export function ProgressRing({
  percent,
  size = 168,
  stroke = 13,
  color,
  track,
  trackStroke = stroke,
  resetOnComplete,
  tip,
  children,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  trackStroke?: number;
  /** Empty the ring shortly after it fills, ready for the next round. */
  resetOnComplete?: boolean;
  /** Rendered at the moving end of the stroke (the round badge). */
  tip?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const value = useSharedValue(0);
  const clamped = Math.max(0, Math.min(100, percent));

  useEffect(() => {
    if (!resetOnComplete || clamped < 100) {
      value.value = withTiming(clamped, { duration: 700, easing: Easing.out(Easing.cubic) });
      return;
    }
    value.value = withTiming(100, { duration: 700, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) {
        value.value = withDelay(900, withTiming(0, { duration: 450, easing: Easing.inOut(Easing.cubic) }));
      }
    });
  }, [clamped, resetOnComplete, value]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: c - (c * value.value) / 100,
  }));

  // The stroke starts at 12 o'clock, so the tip angle is offset by a quarter turn.
  const tipStyle = useAnimatedStyle(() => {
    const angle = (value.value / 100) * Math.PI * 2 - Math.PI / 2;
    return {
      transform: [{ translateX: r * Math.cos(angle) }, { translateY: r * Math.sin(angle) }],
    };
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? colors.track} strokeWidth={trackStroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? colors.primary}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
        />
      </Svg>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      {tip ? (
        <View pointerEvents="none" style={styles.tipLayer}>
          <Animated.View style={tipStyle}>{tip}</Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tipLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
