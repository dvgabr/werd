import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View, type TextInputProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { minTouch, radius, spacing, space, typeScale } from '../theme';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { Icon, type IconName } from './Icon';
import { T } from './Text';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const bg = variant === 'primary' ? colors.primary : variant === 'secondary' ? colors.primarySoft : 'transparent';
  const fg = variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.error : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, flexDirection: rtl ? 'row-reverse' : 'row' },
        (variant === 'ghost' || variant === 'danger') && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <T variant="body" weight="semibold" color={fg}>
        {label}
      </T>
    </Pressable>
  );
}

export function Field({ style, ...props }: TextInputProps) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return <TextInput placeholderTextColor={colors.textFaint} {...props} style={[styles.field,
    { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }, style]} />;
}

export function CheckCircle({ checked, onPress, size = 28 }: { checked: boolean; onPress?: () => void; size?: number }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (checked) scale.value = withSequence(withTiming(1.18, { duration: 120 }), withTiming(1, { duration: 140 }));
  }, [checked, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable onPress={onPress} disabled={!onPress} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <Animated.View
        style={[
          styles.check,
          { width: size, height: size, borderRadius: size / 2, borderColor: checked ? colors.primary : colors.borderStrong },
          checked && { backgroundColor: colors.primary },
          anim,
        ]}
      >
        {checked ? <Icon name="check" size={size * 0.62} color={colors.onPrimary} strokeWidth={2.4} /> : null}
      </Animated.View>
    </Pressable>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const { colors } = useTheme();
  const { rtl, t } = useI18n();
  return (
    <View style={[styles.stepper, { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: colors.border }]}>
      <Pressable onPress={() => onChange(Math.min(max, value + step))} hitSlop={6} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={t('common.increase')}>
        <Icon name="plus" size={16} color={colors.text} />
      </Pressable>
      <View style={[styles.stepValue, { borderColor: colors.border }]}>
        <T variant="small" weight="medium">
          {value}
        </T>
      </View>
      <Pressable onPress={() => onChange(Math.max(min, value - step))} hitSlop={6} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={t('common.decrease')}>
        <Icon name="minus" size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={[styles.segment, on && { backgroundColor: colors.surface }]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <T variant="small" weight={on ? 'semibold' : 'regular'} color={on ? colors.text : colors.textMuted}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SwitchRow({ label, sub, value, onValueChange, disabled = false }: { label: string; sub?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={[styles.switchRow, { flexDirection: rtl ? 'row-reverse' : 'row', opacity: disabled ? 0.4 : 1 }]}>
      <View style={{ flex: 1 }}>
        <T variant="body" weight="medium">
          {label}
        </T>
        {sub ? (
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onValueChange={onValueChange}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export function Toggle({
  value,
  onValueChange,
  label,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      style={[styles.toggle, { backgroundColor: value ? colors.primary : colors.borderStrong }]}
    >
      <View style={[styles.toggleKnob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
  );
}

export function Pill({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={{ selected: active }}
      style={[
        styles.pill,
        { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border },
      ]}
    >
      <T variant="small" weight={active ? 'semibold' : 'regular'} color={active ? colors.onPrimary : colors.textMuted}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: minTouch, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: typeScale.body.size },
  button: { minHeight: minTouch + spacing.sm, paddingVertical: spacing.sm, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: space(2), paddingHorizontal: space(5) },
  check: { borderWidth: 1.6, alignItems: 'center', justifyContent: 'center' },
  stepper: { alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, overflow: 'hidden' },
  stepBtn: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  segment: { flex: 1, minHeight: minTouch, justifyContent: 'center', paddingVertical: spacing.sm, borderRadius: radius.pill, alignItems: 'center' },
  switchRow: { alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, justifyContent: 'center' },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  pill: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
