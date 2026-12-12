import React, { useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { radius, shadows, space } from '../../src/theme';
import type { Activity } from '../../src/types';

const ROW_H = 62;

function haptic() {
  Haptics.selectionAsync().catch(() => {});
}

function DragRow({
  activity,
  index,
  dragging,
  offset,
  title,
  subtitle,
  onGrant,
  onMove,
  onRelease,
}: {
  activity: Activity;
  index: number;
  dragging: boolean;
  offset: number;
  title: string;
  subtitle: string;
  onGrant: (index: number) => void;
  onMove: (dy: number) => void;
  onRelease: () => void;
}) {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const latest = useRef({ index, onGrant, onMove, onRelease });
  latest.current = { index, onGrant, onMove, onRelease };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => latest.current.onGrant(latest.current.index),
      onPanResponderMove: (_e, g) => latest.current.onMove(g.dy),
      onPanResponderRelease: () => latest.current.onRelease(),
      onPanResponderTerminate: () => latest.current.onRelease(),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  return (
    <View
      style={[
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          borderTopWidth: index > 0 && !dragging ? StyleSheet.hairlineWidth : 0,
          borderTopColor: colors.border,
          backgroundColor: dragging ? colors.surface : 'transparent',
          transform: [{ translateY: dragging ? offset : 0 }],
          zIndex: dragging ? 10 : 0,
          borderRadius: dragging ? radius.md : 0,
          ...(dragging ? shadows.dragging : null),
        },
      ]}
    >
      <View {...pan.panHandlers} style={styles.handle} accessibilityLabel={`drag-${activity.id}`}>
        <View style={[styles.grip, { backgroundColor: dragging ? colors.primary : colors.borderStrong }]}>
          <View style={[styles.gripLine, { backgroundColor: dragging ? colors.onPrimary : colors.textFaint }]} />
          <View style={[styles.gripLine, { backgroundColor: dragging ? colors.onPrimary : colors.textFaint }]} />
          <View style={[styles.gripLine, { backgroundColor: dragging ? colors.onPrimary : colors.textFaint }]} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <T variant="body" weight="medium" numberOfLines={1}>
          {title}
        </T>
        <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ marginTop: 2 }}>
          {subtitle}
        </T>
      </View>
    </View>
  );
}

export default function ReorderActivitiesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const reorderActivities = useStore((s) => s.reorderActivities);

  const [order, setOrder] = useState<Activity[]>(() =>
    activities.filter((a) => !a.archived).slice().sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const [dragId, setDragId] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const orderRef = useRef(order);
  orderRef.current = order;
  const drag = useRef<{ id: string; baseIndex: number } | null>(null);

  const label = (a: Activity) => (lang === 'ar' ? a.titleAr : a.titleEn || a.titleAr);
  const subtitleOf = (a: Activity) => {
    const cat = t(`cat.${a.category}`);
    if (a.tracking === 'boolean') return cat;
    const unit = (lang === 'ar' ? a.unitAr : a.unitEn) ?? t('unit.timesShort');
    return `${cat} · ${a.target} ${unit}`;
  };

  const onGrant = (index: number) => {
    const list = orderRef.current;
    const item = list[index];
    if (!item) return;
    drag.current = { id: item.id, baseIndex: index };
    setDragId(item.id);
    setOffset(0);
    haptic();
  };

  const onMove = (dy: number) => {
    const d = drag.current;
    if (!d) return;
    const list = orderRef.current;
    const cur = list.findIndex((a) => a.id === d.id);
    if (cur < 0) return;
    const to = Math.max(0, Math.min(list.length - 1, d.baseIndex + Math.round(dy / ROW_H)));
    if (to !== cur) {
      const next = list.slice();
      const [moved] = next.splice(cur, 1);
      next.splice(to, 0, moved);
      orderRef.current = next;
      setOrder(next);
      setDirty(true);
      haptic();
    }
    setOffset(dy - (to - d.baseIndex) * ROW_H);
  };

  const onRelease = () => {
    drag.current = null;
    setDragId(null);
    setOffset(0);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await reorderActivities(orderRef.current.map((a) => a.id));
      setDirty(false);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll={false}>
      <PageHeader title={t('order.title')} subtitle={t('order.subtitle')} onBack={() => router.back()} />

      <View style={{ paddingHorizontal: space(4), gap: space(4), flex: 1 }}>
        <View style={[styles.hint, { backgroundColor: colors.primarySoft }]}>
          <Icon name="info" size={15} color={colors.primary} />
          <T variant="tiny" color={colors.primary} style={{ flex: 1 }}>
            {t('order.hint')}
          </T>
        </View>

        <Card padded={false} style={{ flex: 1 }}>
          <ScrollView scrollEnabled={dragId === null} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 2 }}>
            {order.map((a, i) => (
              <DragRow
                key={a.id}
                activity={a}
                index={i}
                dragging={dragId === a.id}
                offset={offset}
                title={label(a)}
                subtitle={subtitleOf(a)}
                onGrant={onGrant}
                onMove={onMove}
                onRelease={onRelease}
              />
            ))}
          </ScrollView>
        </Card>

        <Pressable
          onPress={save}
          disabled={saving}
          style={[styles.saveBtn, { backgroundColor: dirty ? colors.primary : colors.primarySoft, opacity: saving ? 0.6 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={t('order.save')}
        >
          <T variant="body" weight="semibold" color={dirty ? colors.onPrimary : colors.primary}>
            {t('order.save')}
          </T>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    height: ROW_H,
    userSelect: 'none',
    alignItems: 'center',
    paddingHorizontal: space(3),
    gap: space(3),
  },
  handle: {
    width: 34,
    height: ROW_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grip: {
    width: 22,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  gripLine: { width: 10, height: 1.5, borderRadius: 1 },
  hint: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: space(2),
    padding: space(3),
    borderRadius: radius.md,
  },
  saveBtn: {
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
