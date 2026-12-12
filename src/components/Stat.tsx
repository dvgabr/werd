import React from 'react';
import { View } from 'react-native';
import { T } from './Text';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { space } from '../theme';

/** A single label/value pair, used by the analytics and detail sections. */
export function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T variant="tiny" color={colors.textFaint}>
        {label}
      </T>
      <T variant="title" weight="semibold" color={danger ? colors.error : colors.text} style={{ writingDirection: 'ltr' }}>
        {value}
      </T>
    </View>
  );
}

/** A label on one side and its value on the other, right for RTL layouts. */
export function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3) }}>
      <T variant="tiny" color={colors.textFaint}>
        {label}
      </T>
      <T variant="small" weight="medium" style={{ writingDirection: 'ltr' }}>
        {value}
      </T>
    </View>
  );
}
