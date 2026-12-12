import React from 'react';
import { StyleSheet, View } from 'react-native';
import { T } from './Text';
import { useTheme } from '../theme/useTheme';
import { space } from '../theme';

/**
 * A ratio always says what its two numbers mean. "0 / 11" alone reads as
 * "0 of 11 entries"; the label is what makes it "0 of 11 days".
 */
export function Ratio({ label, done, total }: { label: string; done: number; total: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <T variant="tiny" color={colors.textFaint}>
        {label}
      </T>
      <T variant="body" weight="semibold" style={styles.numeric}>
        {`${done} / ${total}`}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-end', gap: 2 },
  // Counts stay left to right inside an RTL screen so "0 / 11" never flips.
  numeric: { writingDirection: 'ltr' },
});
