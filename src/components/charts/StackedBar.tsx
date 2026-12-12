import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { T } from '../Text';
import { space } from '../../theme';

export type StackSegment = { key: string; label: string; value: number; color: string };

/**
 * One bar per row, split by real counts. Tapping a slice shows what it is, so a
 * colour never has to be guessed.
 */
export function StackedBar({
  title,
  segments,
  height = 12,
}: {
  title?: string;
  segments: StackSegment[];
  height?: number;
}) {
  const { colors } = useTheme();
  const [active, setActive] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const picked = segments.find((s) => s.key === active) ?? null;

  return (
    <View style={styles.wrap}>
      {title ? <T variant="small">{title}</T> : null}
      <View style={[styles.bar, { height, backgroundColor: colors.track }]}>
        {total > 0
          ? segments.map((segment) =>
              segment.value > 0 ? (
                <Pressable
                  key={segment.key}
                  onPress={() => setActive(active === segment.key ? null : segment.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${segment.label} ${segment.value}`}
                  style={{ flex: segment.value, backgroundColor: segment.color }}
                />
              ) : null,
            )
          : null}
      </View>
      <View style={styles.footer}>
        {picked ? (
          <T variant="small" muted style={styles.numeric}>
            {`${picked.label}: ${picked.value} / ${total}`}
          </T>
        ) : (
          <T variant="tiny" color={colors.textFaint}>
            {total > 0 ? '' : ''}
          </T>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(1.5) },
  bar: { flexDirection: 'row', borderRadius: 4, overflow: 'hidden', width: '100%' },
  footer: { minHeight: 16 },
  numeric: { writingDirection: 'ltr' },
});
