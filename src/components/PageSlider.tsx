import React, { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { T } from './Text';
import { useTheme } from '../theme/useTheme';
import { radius, space } from '../theme';

type Props = {
  min: number;
  max: number;
  /** The page the slider starts on; the parent owns the committed value. */
  value: number;
  /** Fires on every move, so the caller can show the page while dragging. */
  onChange: (value: number) => void;
  /** Fires once the finger lifts, so the caller can save the page. */
  onCommit: (value: number) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  /** Formats a page for the bubble, so the digits stay in the app's hands. */
  format: (value: number) => string;
};

/**
 * A page slider for the khatma. Built on the responder system rather than a
 * native slider so it behaves the same on web, iOS and Android, follows the
 * theme in dark mode, and stays usable at 320px: the track spans the card and
 * the value bubble sits above the thumb instead of beside it.
 */
export function PageSlider({ min, max, value, onChange, onCommit, disabled, accessibilityLabel, format }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);

  const span = Math.max(1, max - min);
  const current = Math.min(max, Math.max(min, preview ?? value));
  const ratio = (current - min) / span;
  const thumb = 22;
  const travel = Math.max(0, width - thumb);
  const left = travel * ratio;

  const pageAt = (event: GestureResponderEvent): number => {
    const x = event.nativeEvent.locationX;
    if (travel <= 0) return current;
    const raw = min + Math.round((Math.min(travel, Math.max(0, x - thumb / 2)) / travel) * span);
    return Math.min(max, Math.max(min, raw));
  };

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <View style={styles.wrap}>
      <View style={styles.bubbleRow} pointerEvents="none">
        <View style={[styles.bubble, { backgroundColor: colors.primary, opacity: dragging ? 1 : 0.85 }]}>
          <T variant="tiny" weight="semibold" color={colors.onPrimary} style={{ writingDirection: 'ltr' }}>
            {format(current)}
          </T>
        </View>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: current }}
        onLayout={onLayout}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderGrant={(event) => {
          setDragging(true);
          const next = pageAt(event);
          setPreview(next);
          onChange(next);
        }}
        onResponderMove={(event) => {
          const next = pageAt(event);
          setPreview(next);
          onChange(next);
        }}
        onResponderRelease={(event) => {
          const next = pageAt(event);
          setDragging(false);
          setPreview(null);
          onCommit(next);
        }}
        onResponderTerminate={() => {
          setDragging(false);
          setPreview(null);
        }}
        style={styles.hit}
      >
        <View style={[styles.track, { backgroundColor: colors.border, opacity: disabled ? 0.6 : 1 }]}>
          <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: colors.primary }]} />
        </View>
        <View
          style={[
            styles.thumb,
            {
              left,
              backgroundColor: colors.surface,
              borderColor: colors.primary,
              transform: [{ scale: dragging ? 1.12 : 1 }],
            },
          ]}
        />
      </View>
      <View style={styles.ends}>
        <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>{format(min)}</T>
        <T variant="tiny" color={colors.textFaint} style={{ writingDirection: 'ltr' }}>{format(max)}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space(1) },
  bubbleRow: { alignItems: 'center', height: 26, justifyContent: 'flex-end' },
  bubble: { minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(2), paddingVertical: 3, borderRadius: radius.pill },
  hit: { height: 44, justifyContent: 'center' },
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill },
  thumb: { position: 'absolute', width: 22, height: 22, borderRadius: radius.pill, borderWidth: 2 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -space(1) },
});
