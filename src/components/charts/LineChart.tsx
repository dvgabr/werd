import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../Text';
import { space } from '../../theme';

export type LinePoint = { label: string; value: number };

/**
 * Commitment over time. Values are 0-100 percentages; the y axis is fixed at 0-100
 * so the shape of the line means the same thing in every period.
 */
export function LineChart({ data, height = 132, max = 100 }: { data: LinePoint[]; height?: number; max?: number }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const [width, setWidth] = useState(0);
  const pad = 8;
  const inner = Math.max(1, width - pad * 2);
  const innerH = height - pad * 2;

  const x = (i: number) => {
    // The axis labels already follow the reading direction, so the points must
    // follow it too: oldest on the right in Arabic, newest on the right in English.
    const step = rtl ? data.length - 1 - i : i;
    return pad + (data.length <= 1 ? inner / 2 : (step * inner) / (data.length - 1));
  };
  const y = (v: number) => pad + (1 - Math.max(0, Math.min(max, v)) / Math.max(1, max)) * innerH;

  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area =
    data.length > 1
      ? `${line} L${x(data.length - 1).toFixed(1)},${(pad + innerH).toFixed(1)} L${x(0).toFixed(1)},${(pad + innerH).toFixed(1)} Z`
      : '';
  const last = data.length ? data[data.length - 1] : null;

  return (
    <View>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {[0, 50, 100].map((g) => (
              <Line
                key={g}
                x1={pad}
                x2={width - pad}
                y1={y(g)}
                y2={y(g)}
                stroke={colors.border}
                strokeWidth={1}
                strokeDasharray={g === 0 ? undefined : '3 5'}
              />
            ))}
            {area ? <Path d={area} fill={colors.primary} fillOpacity={0.1} /> : null}
            {data.length > 1 ? (
              <Path d={line} stroke={colors.primary} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            ) : null}
            {last ? <Circle cx={x(data.length - 1)} cy={y(last.value)} r={3.6} fill={colors.primary} /> : null}
          </Svg>
        ) : null}
      </View>
      <View style={[styles.axis, { flexDirection: rtl ? 'row' : 'row-reverse' }]}>
        <T variant="tiny" color={colors.textFaint}>
          {data.length ? data[data.length - 1].label : ''}
        </T>
        <View style={{ flex: 1 }} />
        <T variant="tiny" color={colors.textFaint}>
          {data.length ? data[0].label : ''}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { marginTop: space(2) },
});
