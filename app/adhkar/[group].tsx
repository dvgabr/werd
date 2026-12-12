import React, { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useStore } from '../../src/store';
import { useGoBack } from '../../src/hooks/useGoBack';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Meter } from '../../src/components/Bars';
import { radius, space } from '../../src/theme';
import { adhkarByGroup, type DhikrGroup } from '../../src/data/content';

const LABELS: Record<string, string> = {
  morning: 'adhkar.morning',
  evening: 'adhkar.evening',
  after: 'adhkar.after',
  sleep: 'adhkar.sleepWaking',
  waking: 'adhkar.waking',
  home: 'adhkar.home',
  mosque: 'adhkar.mosque',
  general: 'adhkar.general',
};

function DoneMark({ complete }: { complete: boolean }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (complete) scale.value = withSequence(withTiming(1.35, { duration: 130 }), withTiming(1, { duration: 170 }));
  }, [complete, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (!complete) return null;
  return (
    <Animated.View style={anim} accessibilityElementsHidden>
      <Icon name="check" size={15} color={colors.primary} strokeWidth={2.6} />
    </Animated.View>
  );
}

export default function AdhkarReading() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const dhikr = useStore((s) => s.dhikr);
  const setDhikrItem = useStore((s) => s.setDhikrItem);
  const [pulse, setPulse] = useState<string | null>(null);

  const list = useMemo(() => adhkarByGroup((group as DhikrGroup) ?? 'morning'), [group]);
  const done = list.filter((d) => (dhikr[d.id]?.count ?? 0) >= d.count).length;
  const percent = list.length ? Math.round((done / list.length) * 100) : 0;

  const bump = (id: string, target: number) => {
    const current = dhikr[id]?.count ?? 0;
    if (current >= target) return;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setPulse(id);
    setDhikrItem(id, current + 1, target);
  };

  const reset = (id: string, target: number) => {
    const doReset = () => setDhikrItem(id, 0, target);
    if (Platform.OS === 'web') {
      doReset();
      return;
    }
    Alert.alert(t('adhkar.reset'), t('adhkar.resetConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.confirm'), onPress: doReset, style: 'destructive' },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <View style={[styles.headerRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Pressable onPress={goBack} hitSlop={10} style={[styles.backBtn, { borderColor: colors.border }]}>
            <Icon name="back" size={18} color={colors.text} flip={rtl} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <T variant="title" weight="semibold">
              {t(LABELS[group ?? 'morning'] ?? 'adhkar.title')}
            </T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
              {`${done} ${t('common.of')} ${list.length}`}
            </T>
          </View>
        </View>
        <View style={{ marginTop: space(3) }}>
          <Meter percent={percent} height={4} />
        </View>
      </View>

      <FlatList
        data={list}
        keyExtractor={(d) => d.id}
        contentContainerStyle={{ padding: space(4), paddingBottom: space(28), gap: space(3) }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        renderItem={({ item: d }) => {
          const count = dhikr[d.id]?.count ?? 0;
          const complete = count >= d.count;
          return (
            <Pressable
              key={d.id}
              onPress={() => bump(d.id, d.count)}
              onLongPress={() => reset(d.id, d.count)}
              style={[
                styles.card,
                {
                  backgroundColor: complete ? colors.primarySoft : colors.surface,
                  borderColor: complete ? 'transparent' : colors.border,
                  transform: pulse === d.id ? [{ scale: 0.995 }] : undefined,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={d.title}
            >
              <View style={[styles.cardHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="small" weight="medium" color={complete ? colors.primary : colors.textMuted} style={{ flex: 1 }}>
                  {d.title}
                </T>
                <View style={[styles.countChip, { backgroundColor: complete ? colors.primary : colors.surfaceAlt }]}>
                  <T variant="tiny" weight="semibold" color={complete ? colors.onPrimary : colors.textMuted} style={{ writingDirection: 'ltr' }}>
                    {`${count} / ${d.count}`}
                  </T>
                </View>
              </View>
              <T variant="dhikr" style={{ marginTop: space(3) }}>
                {d.text}
              </T>
              <View style={[styles.cardFoot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="info" size={12} color={colors.textFaint} />
                <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                  {d.source}
                </T>
                <DoneMark complete={complete} />
              </View>
            </Pressable>
          );
        }}
      />

      <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + space(3) }]}>
        <View style={{ flex: 1 }}>
          <T variant="tiny" color={colors.textFaint}>
            {t('adhkar.progress')}
          </T>
          <T variant="body" weight="semibold">
            {`${percent}%`}
          </T>
        </View>
        <Pressable onPress={goBack} style={[styles.footerBtn, { backgroundColor: colors.primary }]}>
          <T variant="body" weight="semibold" color={colors.onPrimary}>
            {t('adhkar.finish')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: space(4), paddingBottom: space(3) },
  headerRow: { alignItems: 'center', gap: space(3) },
  backBtn: { width: 36, height: 36, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space(4) },
  cardHead: { alignItems: 'center', gap: space(2) },
  countChip: { paddingHorizontal: space(2.5), paddingVertical: 3, borderRadius: radius.pill },
  cardFoot: { alignItems: 'center', gap: 6, marginTop: space(4) },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: space(4), paddingHorizontal: space(5), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth },
  footerBtn: { paddingHorizontal: space(6), height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
