import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../theme/useTheme';
import { T } from '../Text';
import { space } from '../../theme';

export type DonutSegment = { key: string; label: string; value: number; color: string };

/**
 * A ring split by real counts. Tapping a segment shows its label and value under
 * the ring, which is the mobile stand-in for a hover tooltip.
 */
export function Donut({
  segments,
  size = 132,
  stroke = 16,
  centerLabel,
  centerValue,
}: {
  segments: DonutSegment[];
  size?: number;
  stroke?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const { colors } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const picked = segments.find((s) => s.key === active) ?? null;

  let offset = 0;
  return (
    <View style={styles.wrap}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.track} strokeWidth={stroke} fill="none" />
          {total > 0
            ? segments.map((segment) => {
                if (segment.value <= 0) return null;
                const length = (segment.value / total) * circumference;
                const dash = `${Math.max(0, length - 2)} ${circumference - Math.max(0, length - 2)}`;
                const rotation = (offset / total) * 360 - 90;
                offset += segment.value;
                return (
                  <Circle
                    key={segment.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={segment.color}
                    strokeWidth={stroke}
                    fill="none"
                    strokeDasharray={dash}
                    strokeLinecap="butt"
                    rotation={rotation}
                    origin={`${size / 2}, ${size / 2}`}
                  />
                );
              })
            : null}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <T variant="h2" weight="semibold">
            {picked ? String(picked.value) : centerValue ?? String(total)}
          </T>
          <T variant="tiny" color={colors.textFaint} style={styles.centerLabel}>
            {picked ? picked.label : centerLabel ?? ''}
          </T>
        </View>
      </View>
      <View style={styles.legend}>
        {segments.map((segment) => (
          <Pressable
            key={segment.key}
            onPress={() => setActive(active === segment.key ? null : segment.key)}
            accessibilityRole="button"
            style={styles.legendRow}
          >
            <View style={[styles.dot, { backgroundColor: segment.color }]} />
            <T variant="small" style={styles.grow} muted={active !== null && active !== segment.key}>
              {segment.label}
            </T>
            <T variant="small" muted style={styles.numeric}>
              {String(segment.value)}
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  centerLabel: { textAlign: 'center', paddingHorizontal: 8 },
  legend: { flex: 1, gap: 2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 2 },
  dot: { width: 8, height: 8, borderRadius: 2 },
  grow: { flex: 1 },
  numeric: { writingDirection: 'ltr' },
});
