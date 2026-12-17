import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Icon, type IconName } from './Icon';
import { radius, space } from '../theme';

type Entry = { route: string; labelKey: string; icon: IconName };

/**
 * The app's sections in one place, instead of a grid of buttons on the home
 * screen. It opens from the side the app reads from, closes on a tap outside or
 * on a drag back towards the edge, and every row is the same height so the list
 * reads as one column.
 */
/**
 * The same sections, grouped so the list reads as a few short shelves instead of
 * fifteen rows: what you read, what you track, and the rest. The order inside a
 * group is the order he meets it in the app.
 */
const GROUPS: { titleKey: string; entries: Entry[] }[] = [
  {
    titleKey: 'drawer.groupWorship',
    entries: [
      { route: '/prayers', labelKey: 'nav.worship', icon: 'mosque' },
      { route: '/adhkar', labelKey: 'nav.adhkar', icon: 'sun' },
      { route: '/tasbeeh', labelKey: 'tasbeeh.title', icon: 'beads' },
      { route: '/fasting', labelKey: 'today.fasting', icon: 'moon' },
    ],
  },
  {
    titleKey: 'drawer.groupReading',
    entries: [
      { route: '/quran', labelKey: 'ux.quran', icon: 'book' },
      { route: '/tafsir', labelKey: 'tafsir.title', icon: 'book' },
      { route: '/hadith', labelKey: 'drawer.hadith', icon: 'book' },
      { route: '/books', labelKey: 'books.title', icon: 'book' },
      { route: '/library', labelKey: 'library.title', icon: 'library' },
      { route: '/listening', labelKey: 'listening.shortcut', icon: 'headphones' },
    ],
  },
  {
    titleKey: 'drawer.groupFollowUp',
    entries: [
      { route: '/progress', labelKey: 'drawer.todayProgress', icon: 'chart' },
      { route: '/routines', labelKey: 'routines.title', icon: 'list' },
      { route: '/calendar', labelKey: 'calendar.title', icon: 'calendar' },
      { route: '/occasions', labelKey: 'occasions.title', icon: 'calendar' },
    ],
  },
  {
    titleKey: 'drawer.groupSettings',
    entries: [{ route: '/settings', labelKey: 'profile.settings', icon: 'sliders' }],
  },
];

export function AppDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(320, Math.round(width * 0.84));

  // Animated values live in state, not refs: they are read while rendering the
  // panel's transform, and a ref read during render is what React warns about.
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  // In RTL the drawer comes in from the right, the side the reading starts at.
  const side: 'left' | 'right' = rtl ? 'right' : 'left';

  useEffect(() => {
    if (!open) return;
    progress.setValue(0);
    drag.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [open, progress, drag]);

  const go = (route: string) => {
    onClose();
    router.push(route as never);
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => {
          drag.setValue(side === 'right' ? Math.max(0, gesture.dx) : Math.min(0, gesture.dx));
        },
        onPanResponderRelease: (_event, gesture) => {
          const passed = side === 'right' ? gesture.dx > 60 : gesture.dx < -60;
          if (passed) onClose();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
      }),
    [drag, onClose, side],
  );

  const slide = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [side === 'right' ? panelWidth : -panelWidth, 0] }),
    drag,
  );

  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <Animated.View
          {...pan.panHandlers}
          style={[
            styles.panel,
            {
              width: panelWidth,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              transform: [{ translateX: slide }],
              [side]: 0,
            },
          ]}
        >
          <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row', borderBottomColor: colors.border }]}>
            <T variant="title" weight="semibold" style={{ flex: 1 }}>{t('drawer.title')}</T>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.close}>
              <Icon name="close" size={18} color={colors.textFaint} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingVertical: space(2) }} showsVerticalScrollIndicator={false}>
            {GROUPS.map((group) => (
              <View key={group.titleKey} style={{ paddingBottom: space(2) }}>
                <T
                  variant="tiny"
                  color={colors.textFaint}
                  style={[styles.groupTitle, { textAlign: rtl ? 'right' : 'left' }]}
                >
                  {t(group.titleKey)}
                </T>
                {group.entries.map((entry) => (
                  <Pressable
                    key={entry.route}
                    onPress={() => go(entry.route)}
                    accessibilityRole="button"
                    accessibilityLabel={t(entry.labelKey)}
                    style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
                  >
                    <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                      <Icon name={entry.icon} size={16} color={colors.primary} />
                    </View>
                    <T variant="small" weight="medium" style={{ flex: 1 }}>{t(entry.labelKey)}</T>
                    <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { position: 'absolute', top: 0, bottom: 0, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  head: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingTop: space(6), paddingBottom: space(3), borderBottomWidth: StyleSheet.hairlineWidth },
  close: { padding: space(1) },
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  groupTitle: { paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(1) },
  icon: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
