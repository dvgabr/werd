import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { useI18n } from '../../i18n';
import { T } from '../../components/Text';
import { Icon } from '../../components/Icon';
import { minTouch, radius, space } from '../../theme';
import type { PrayerStatus } from '../../types';

export function statusColor(status: PrayerStatus, colors: ReturnType<typeof useTheme>['colors']) {
  switch (status) {
    case 'ontime':
      return colors.success;
    case 'late':
      return colors.warning;
    case 'missed':
      return colors.error;
    default:
      return colors.textFaint;
  }
}

export function PrayerRow({
  name,
  time,
  status,
  due,
  onPress,
  next,
}: {
  name: string;
  time: string;
  status: PrayerStatus;
  due: boolean;
  onPress?: () => void;
  next?: boolean;
}) {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const color = statusColor(status, colors);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.65 : 1 },
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${name}، ${time}، ${t(`prayer.${status}`)}`}
      accessibilityState={{ disabled: !onPress }}
    >
      <View
        style={[
          styles.dot,
          { borderColor: status === 'none' ? colors.borderStrong : color, backgroundColor: status === 'none' ? 'transparent' : color },
        ]}
      >
        {status !== 'none' ? <Icon name="check" size={12} color={colors.onPrimary} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T variant="body" weight={next ? 'semibold' : 'medium'} color={next ? colors.primary : colors.text}>
          {name}
        </T>
      </View>
      <T variant="body" weight="medium" color={colors.text} style={{ fontVariant: ['tabular-nums'], letterSpacing: 0.4 }}>
        {time}
      </T>
      <View style={[styles.chip, { backgroundColor: status === 'none' ? colors.surfaceAlt : `${color}1F` }]}>
        <T variant="tiny" color={status === 'none' ? colors.textFaint : color} weight="medium">
          {t(`prayer.${status}`)}
        </T>
      </View>
      {due ? <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} /> : <View style={{ width: 15 }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: minTouch, alignItems: 'center', gap: space(2), paddingVertical: space(2) },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: space(2.5), paddingVertical: 3, borderRadius: radius.pill, minWidth: 62, alignItems: 'center' },
});
