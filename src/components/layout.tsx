import React from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGoBack } from '../hooks/useGoBack';
import { minTouch, radius, shadows, spacing, space } from '../theme';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { Icon, type IconName } from './Icon';
import { T } from './Text';

export function Screen({
  children,
  scroll = true,
  style,
  contentStyle,
  edgesTop = true,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edgesTop?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: edgesTop ? insets.top : 0 };
  if (!scroll) {
    return <View style={[styles.screen, { backgroundColor: colors.bg }, pad, style]}>{children}</View>;
  }
  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }, style]}
      contentContainerStyle={[{ paddingTop: (edgesTop ? insets.top : 0) + space(2), paddingBottom: space(24) }, contentStyle]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  padded = true,
  tone = 'surface',
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: 'surface' | 'alt' | 'primarySoft';
}) {
  const { colors, scheme } = useTheme();
  const bg = tone === 'alt' ? colors.surfaceAlt : tone === 'primarySoft' ? colors.primarySoft : colors.surface;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg, borderColor: colors.border },
        padded && { padding: space(4) },
        scheme === 'light' && styles.shadowLight,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <View style={[styles.sectionHeader, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <T variant="tiny" weight="medium" color={colors.textFaint} style={styles.sectionTitle}>
        {title.toUpperCase()}
      </T>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" style={styles.sectionAction}>
          <T variant="small" weight="medium" color={colors.primary}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Row({
  label,
  sub,
  icon,
  value,
  onPress,
  chevron = true,
  trailing,
  destructive,
  last,
}: {
  label: string;
  sub?: string;
  icon?: IconName;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  trailing?: React.ReactNode;
  destructive?: boolean;
  last?: boolean;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.6 : 1 },
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: colors.primarySoft }]}>
          <Icon name={icon} size={18} color={colors.primary} />
        </View>
      ) : null}
      <View style={[styles.rowBody, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
        <T variant="body" weight="medium" color={destructive ? colors.error : colors.text}>
          {label}
        </T>
        {sub ? (
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </View>
      {trailing}
      {value ? (
        <T variant="small" color={colors.textMuted}>
          {value}
        </T>
      ) : null}
      {chevron && onPress ? <Icon name="chevron" size={17} color={colors.textFaint} flip={rtl} /> : null}
    </Pressable>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: inset }} />;
}

export function Spacer({ h = 4 }: { h?: number }) {
  return <View style={{ height: space(h) }} />;
}

export function EmptyState({ icon = 'info', title, body }: { icon?: IconName; title: string; body?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
        <Icon name={icon} size={26} color={colors.primary} />
      </View>
      <T variant="body" weight="medium" align="center" style={{ marginTop: space(3) }}>
        {title}
      </T>
      {body ? (
        <T variant="small" color={colors.textMuted} align="center" style={{ marginTop: space(1), maxWidth: 280 }}>
          {body}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  shadowLight: shadows.card,
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(5),
    paddingBottom: space(2),
    paddingTop: space(2),
  },
  sectionAction: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: spacing.xs },
  sectionTitle: { letterSpacing: 0.8 },
  row: { alignItems: 'center', gap: space(3), paddingVertical: space(3.5), paddingHorizontal: space(4) },
  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: space(10), paddingHorizontal: space(6) },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  pageHeader: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingBottom: space(4) },
  backBtn: { width: minTouch, height: minTouch, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  headerActions: { alignItems: 'center', gap: space(2) },
});

export function PageHeader({
  title,
  subtitle,
  onBack,
  actions,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { rtl, t } = useI18n();
  const goBack = useGoBack();
  return (
    <View style={[styles.pageHeader, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Pressable
        onPress={onBack ?? goBack}
        style={[styles.backBtn, { borderColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
      >
        <Icon name="back" size={18} color={colors.text} flip={rtl} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <T variant="h1" weight="semibold">
          {title}
        </T>
        {subtitle ? (
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {actions ? <View style={[styles.headerActions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>{actions}</View> : null}
    </View>
  );
}
