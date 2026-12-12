import React from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';

export function WeekBars({ data }: { data: { label: string; percent: number; active?: boolean }[] }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {data.map((d, i) => (
        <View key={`${d.label}-${i}`} style={styles.col}>
          <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
            <View
              style={[
                styles.fill,
                {
                  height: `${Math.max(3, Math.min(100, d.percent))}%`,
                  backgroundColor: d.active ? colors.primary : colors.sage,
                },
              ]}
            />
          </View>
          <T variant="tiny" color={d.active ? colors.text : colors.textFaint} style={{ marginTop: space(1.5), fontSize:9 }}>
            {d.label}
          </T>
        </View>
      ))}
    </View>
  );
}

export function Meter({ percent, color, height = 6 }: { percent: number; color?: string; height?: number }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: colors.surfaceAlt,
        overflow: 'hidden',
        // The filled part grows from the reading edge: right in Arabic, left in
        // English. Without this it filled left-to-right even in Arabic.
        alignItems: rtl ? 'flex-end' : 'flex-start',
      }}
    >
      <View
        style={{
          width: `${Math.max(0, Math.min(100, percent))}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

export function CategoryBar({ label, percent, right }: { label: string; percent: number; right?: string }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={{ gap: space(1.5) }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', justifyContent: 'space-between' }}>
        <T variant="small">{label}</T>
        <T variant="small" color={colors.textMuted}>
          {right ?? `${percent}%`}
        </T>
      </View>
      <Meter percent={percent} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-end', justifyContent: 'space-between', gap: space(2) },
  col: { flex: 1, alignItems: 'center' },
  track: { width: '100%', height: 96, borderRadius: 8, justifyContent: 'flex-end', overflow: 'hidden' },
  fill: { width: '100%', borderRadius: 8 },
});
