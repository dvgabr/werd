import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button, Pill, Stepper, Toggle } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import type { Activity, Category, Frequency, ScheduleKind, TrackingType, Verification } from '../../src/types';
import { parseSchedule } from '../../src/lib/habits';
import { isOfferedNow } from '../../src/lib/sunnah';
import { dayKey } from '../../src/lib/format';
import { buildHabitsReport } from '../../src/lib/habit-report';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

const CATS: Category[] = ['habit', 'learning', 'quran', 'dhikr', 'sunnah', 'adhkar'];
const TRACKS: TrackingType[] = ['boolean', 'counter', 'duration', 'quantity', 'checklist', 'percent'];
const VERIFICATIONS: Verification[] = ['sunnah_muakkadah', 'sunnah', 'mustahabb', 'personal'];
const SCHEDULES: ScheduleKind[] = ['daily', 'weekdays', 'monthDays', 'weeklyTarget', 'monthlyTarget', 'once'];
const WEEK_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Draft = {
  id: string | null;
  titleAr: string;
  titleEn: string;
  category: Category;
  tracking: TrackingType;
  target: number;
  unit: string;
  frequency: Frequency;
  days: number[];
  verification: Verification;
  scheduleKind: ScheduleKind;
  monthDays: string;
  perPeriod: number;
  onceDate: string;
  startDate: string;
  endDate: string;
  checklist: string;
  categoryId: string | null;
};

const EMPTY: Draft = {
  id: null,
  titleAr: '',
  titleEn: '',
  category: 'habit',
  tracking: 'boolean',
  target: 1,
  unit: '',
  frequency: 'daily',
  days: [],
  verification: 'personal',
  scheduleKind: 'daily',
  monthDays: '',
  perPeriod: 3,
  onceDate: '',
  startDate: '',
  endDate: '',
  checklist: '',
  categoryId: null,
};

export default function HabitsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const settings = useStore((s) => s.settings);
  const addActivity = useStore((s) => s.addActivity);
  const saveActivity = useStore((s) => s.saveActivity);
  const archiveActivity = useStore((s) => s.archiveActivity);
  const scheduleHistory = useStore((s) => s.scheduleHistory);
  const habitCategories = useStore((s) => s.habitCategories);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exporting, setExporting] = useState(false);

  const mine = useMemo(() => activities.filter((a) => a.key === null && !a.archived), [activities]);
  const builtin = useMemo(
    () => activities.filter((a) => a.key !== null && !a.archived && isOfferedNow(a, new Date(), settings)),
    [activities, settings],
  );

  const label = (a: Activity) => (lang === 'ar' ? a.titleAr : a.titleEn || a.titleAr);
  const unitOf = (a: Activity) => (lang === 'ar' ? a.unitAr : a.unitEn) ?? t('unit.timesShort');
  const subtitleOf = (a: Activity) => {
    if (a.tracking === 'boolean') return t(`cat.${a.category}`);
    return `${t(`cat.${a.category}`)} · ${a.target} ${unitOf(a)}`;
  };

  const startNew = () => {
    setDraft(EMPTY);
    setConfirmDelete(false);
    setOpen(true);
  };

  const startEdit = (a: Activity) => {
    setDraft({
      id: a.id,
      titleAr: a.titleAr,
      titleEn: a.titleEn,
      category: a.category,
      tracking: a.tracking,
      target: a.target,
      unit: a.unitAr ?? '',
      frequency: a.frequency,
      days: a.days ? a.days.split(',').map(Number) : [],
      verification: a.verification ?? 'personal',
      scheduleKind: parseSchedule(a).kind,
      monthDays: (parseSchedule(a).monthDays ?? []).join(','),
      perPeriod: parseSchedule(a).perWeek ?? parseSchedule(a).perMonth ?? 3,
      onceDate: parseSchedule(a).date ?? '',
      startDate: a.startDate ?? '',
      endDate: a.endDate ?? '',
      checklist: a.checklist ? (JSON.parse(a.checklist) as string[]).join('\n') : '',
      categoryId: a.categoryId ?? null,
    });
    setConfirmDelete(false);
    setOpen(true);
  };

  const scheduleConfigOf = (d: Draft): string | null => {
    switch (d.scheduleKind) {
      case 'weekdays':
        return JSON.stringify({ kind: 'weekdays', weekdays: d.days });
      case 'monthDays':
        return JSON.stringify({
          kind: 'monthDays',
          monthDays: d.monthDays
            .split(',')
            .map((x) => Number(x.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31),
        });
      case 'weeklyTarget':
        return JSON.stringify({ kind: 'weeklyTarget', perWeek: Math.max(1, d.perPeriod) });
      case 'monthlyTarget':
        return JSON.stringify({ kind: 'monthlyTarget', perMonth: Math.max(1, d.perPeriod) });
      case 'once':
        return JSON.stringify({ kind: 'once', date: d.onceDate });
      default:
        return null;
    }
  };

  const save = async () => {
    const title = draft.titleAr.trim();
    if (!title) return;
    const target = draft.tracking === 'boolean' ? 1 : Math.max(1, draft.target);
    const days = draft.scheduleKind === 'weekdays' ? draft.days.join(',') : null;
    const legacyFrequency: Frequency = draft.scheduleKind === 'weekdays' ? 'days' : draft.scheduleKind === 'weeklyTarget' ? 'weekly' : 'daily';
    const scheduleConfig = scheduleConfigOf(draft);
    const checklist = draft.tracking === 'checklist'
      ? JSON.stringify(draft.checklist.split('\n').map((x) => x.trim()).filter(Boolean))
      : null;
    const common = {
      verification: draft.verification,
      scheduleConfig,
      checklist,
      startDate: draft.startDate.trim() || null,
      endDate: draft.endDate.trim() || null,
      targetPeriod: (draft.scheduleKind === 'weeklyTarget' ? 'week' : draft.scheduleKind === 'monthlyTarget' ? 'month' : 'day') as Activity['targetPeriod'],
      categoryId: draft.categoryId,
    };
    if (draft.id) {
      const existing = activities.find((a) => a.id === draft.id);
      if (!existing) return;
      await saveActivity({
        ...existing,
        titleAr: title,
        titleEn: draft.titleEn.trim() || title,
        category: draft.category,
        tracking: draft.tracking,
        target,
        unitAr: draft.unit.trim() || null,
        unitEn: draft.unit.trim() || null,
        frequency: legacyFrequency,
        days,
        ...common,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await addActivity({
        key: null,
        category: draft.category,
        titleAr: title,
        titleEn: draft.titleEn.trim() || title,
        descAr: null,
        descEn: null,
        tracking: draft.tracking,
        target,
        unitAr: draft.unit.trim() || null,
        unitEn: draft.unit.trim() || null,
        frequency: legacyFrequency,
        days,
        icon: 'star',
        sortOrder: activities.length,
        enabled: true,
        archived: false,
        ...common,
      });
    }
    setOpen(false);
    setDraft(EMPTY);
  };

  const destroy = async () => {
    if (!draft.id) return;
    await archiveActivity(draft.id);
    setOpen(false);
    setConfirmDelete(false);
    setDraft(EMPTY);
  };

  const exportReport = async () => {
    setExporting(true);
    try {
      const text = await buildHabitsReport({ activities, scheduleHistory, days: 30, lang });
      const name = `ward-habits-${dayKey(new Date())}.txt`;
      if (Platform.OS === 'web') {
        // On the web there is no share sheet: hand the file to the browser.
        const doc = (globalThis as unknown as { document?: Document }).document;
        const url = (globalThis as unknown as { URL: typeof URL }).URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        if (doc) {
          const link = doc.createElement('a');
          link.href = url;
          link.download = name;
          link.click();
        }
        (globalThis as unknown as { URL: typeof URL }).URL.revokeObjectURL(url);
        return;
      }
      const file = new File(Paths.cache, name);
      file.write(text);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', dialogTitle: t('habits.export') });
      }
    } finally {
      setExporting(false);
    }
  };

  const canSave =
    draft.titleAr.trim().length > 0 &&
    (draft.scheduleKind !== 'weekdays' || draft.days.length > 0) &&
    (draft.scheduleKind !== 'once' || /^\d{4}-\d{2}-\d{2}$/.test(draft.onceDate.trim())) &&
    (draft.scheduleKind !== 'monthDays' || draft.monthDays.trim().length > 0) &&
    (draft.tracking !== 'checklist' || draft.checklist.trim().length > 0);

  return (
    <Screen>
      <PageHeader title={t('habits.title')} subtitle={t('habits.subtitle')} />

      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Pressable
          onPress={() => router.push('/habits/order')}
          style={[styles.orderRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('order.open')}
        >
          <View style={[styles.orderIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="list" size={16} color={colors.primary} />
          </View>
          <T variant="body" weight="medium" style={{ flex: 1 }}>
            {t('order.open')}
          </T>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <Pressable
          onPress={() => router.push('/routines')}
          style={[styles.orderRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('routines.title')}
        >
          <View style={[styles.orderIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="list" size={16} color={colors.primary} />
          </View>
          <T variant="body" weight="medium" style={{ flex: 1 }}>
            {t('routines.title')}
          </T>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <Pressable
          onPress={exportReport}
          disabled={exporting}
          style={[styles.orderRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border, opacity: exporting ? 0.6 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={t('habits.export')}
        >
          <View style={[styles.orderIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="chart" size={16} color={colors.primary} />
          </View>
          <T variant="body" weight="medium" style={{ flex: 1 }}>
            {t('habits.export')}
          </T>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <Pressable
          onPress={() => router.push('/habits/categories')}
          style={[styles.orderRow, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('habitCats.title')}
        >
          <View style={[styles.orderIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="star" size={16} color={colors.primary} />
          </View>
          <T variant="body" weight="medium" style={{ flex: 1 }}>
            {t('habitCats.title')}
          </T>
          <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
        </Pressable>

        <View>
          <SectionHeader title={t('habits.mine')} action={t('habits.new')} onAction={startNew} />
          <Card padded={false}>
            {mine.length === 0 ? (
              <Pressable onPress={startNew} style={styles.emptyRow}>
                <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="plus" size={16} color={colors.primary} />
                </View>
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {t('habits.empty')}
                </T>
              </Pressable>
            ) : (
              mine.map((a, i) => (
                <Pressable
                  key={a.id}
                  onPress={() => router.push(`/habits/${a.id}`)}
                  style={[
                    styles.row,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  ]}
                >
                  <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                    <Icon name="star" size={15} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="body" weight="medium">
                      {label(a)}
                    </T>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                      {subtitleOf(a)}
                    </T>
                  </View>
                  <Pressable
                    onPress={() => startEdit(a)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('habits.edit')}
                    style={{ padding: space(1) }}
                  >
                    <Icon name="edit" size={15} color={colors.textFaint} />
                  </Pressable>
                </Pressable>
              ))
            )}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('habits.builtin')} />
          <Card>
            {builtin.map((a, i) => (
              <View
                key={a.id}
                style={[
                  styles.builtinRow,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <T variant="body" weight="medium" color={a.enabled ? colors.text : colors.textMuted}>
                    {label(a)}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                    {subtitleOf(a)}
                  </T>
                </View>
                <Toggle value={a.enabled} label={label(a)} onValueChange={(v) => saveActivity({ ...a, enabled: v })} />
              </View>
            ))}
          </Card>
        </View>
      </View>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={draft.id ? t('habits.edit') : t('habits.new')}
        footer={
          <View style={{ gap: space(3) }}>
            <Button label={t('common.save')} onPress={save} disabled={!canSave} />
            {draft.id ? (
              confirmDelete ? (
                <Button label={t('common.confirm')} variant="ghost" onPress={destroy} />
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteLink}>
                  <T variant="small" color={colors.error}>
                    {t('habits.archive')}
                  </T>
                </Pressable>
              )
            ) : null}
            {confirmDelete ? (
              <T variant="tiny" color={colors.textFaint} align="center">
                {t('habits.archiveConfirm')}
              </T>
            ) : null}
          </View>
        }
      >
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.nameAr')}
            </T>
            <TextInput
              value={draft.titleAr}
              onChangeText={(v) => setDraft((d) => ({ ...d, titleAr: v }))}
              placeholder={t('habits.nameAr')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'right' }]}
            />
          </View>

          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.nameEn')}
            </T>
            <TextInput
              value={draft.titleEn}
              onChangeText={(v) => setDraft((d) => ({ ...d, titleEn: v }))}
              placeholder={t('habits.nameEn')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
            />
          </View>

          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.category')}
            </T>
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {CATS.map((c) => (
                <Pill key={c} label={t(`cat.${c}`)} active={draft.category === c} onPress={() => setDraft((d) => ({ ...d, category: c }))} />
              ))}
            </View>
          </View>

          {habitCategories.length ? (
            <View>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habitCats.title')}
              </T>
              <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                {habitCategories.map((c) => (
                  <Pill
                    key={c.id}
                    label={lang === 'ar' ? c.nameAr : c.nameEn}
                    active={draft.categoryId === c.id}
                    onPress={() => setDraft((d) => ({ ...d, categoryId: d.categoryId === c.id ? null : c.id }))}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.tracking')}
            </T>
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {TRACKS.map((k) => (
                <Pill
                  key={k}
                  label={t(`track.${k}`)}
                  active={draft.tracking === k}
                  onPress={() =>
                    setDraft((d) => ({
                      ...d,
                      tracking: k,
                      target: k === 'boolean' ? 1 : d.target > 1 ? d.target : 5,
                    }))
                  }
                />
              ))}
            </View>
          </View>

          {draft.tracking !== 'boolean' ? (
            <View style={[styles.inlineRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                  {t('habits.target')}
                </T>
                <Stepper
                  value={draft.target}
                  min={1}
                  max={1000}
                  step={draft.tracking === 'duration' ? 5 : 1}
                  onChange={(v) => setDraft((d) => ({ ...d, target: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                  {t('habits.unit')}
                </T>
                <TextInput
                  value={draft.unit}
                  onChangeText={(v) => setDraft((d) => ({ ...d, unit: v }))}
                  placeholder={draft.tracking === 'duration' ? t('unit.min') : t('unit.timesShort')}
                  placeholderTextColor={colors.textFaint}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
                />
              </View>
            </View>
          ) : null}

          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.verification')}
            </T>
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {VERIFICATIONS.map((v) => (
                <Pill key={v} label={t(`verify.${v === 'sunnah_muakkadah' ? 'muakkadah' : v}`)} active={draft.verification === v} onPress={() => setDraft((d) => ({ ...d, verification: v }))} />
              ))}
            </View>
          </View>

          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
              {t('habits.scheduleKind')}
            </T>
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {SCHEDULES.map((k) => (
                <Pill key={k} label={t(`sched.${k}`)} active={draft.scheduleKind === k} onPress={() => setDraft((d) => ({ ...d, scheduleKind: k }))} />
              ))}
            </View>
          </View>

          {draft.scheduleKind === 'weekdays' ? (
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {(lang === 'ar' ? WEEK_AR : WEEK_EN).map((name, idx) => {
                const on = draft.days.includes(idx);
                return (
                  <Pill
                    key={name}
                    label={name}
                    active={on}
                    onPress={() =>
                      setDraft((d) => ({
                        ...d,
                        days: on ? d.days.filter((x) => x !== idx) : [...d.days, idx].sort(),
                      }))
                    }
                  />
                );
              })}
            </View>
          ) : null}

          {draft.scheduleKind === 'monthDays' ? (
            <View>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habits.monthDays')}
              </T>
              <TextInput
                value={draft.monthDays}
                onChangeText={(v) => setDraft((d) => ({ ...d, monthDays: v }))}
                placeholder="13,14,15"
                placeholderTextColor={colors.textFaint}
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
          ) : null}

          {draft.scheduleKind === 'weeklyTarget' || draft.scheduleKind === 'monthlyTarget' ? (
            <View>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t(draft.scheduleKind === 'weeklyTarget' ? 'habits.timesPerWeek' : 'habits.timesPerMonth')}
              </T>
              <Stepper value={draft.perPeriod} min={1} max={31} step={1} onChange={(v) => setDraft((d) => ({ ...d, perPeriod: v }))} />
            </View>
          ) : null}

          {draft.scheduleKind === 'once' ? (
            <View>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habits.onceDate')}
              </T>
              <TextInput
                value={draft.onceDate}
                onChangeText={(v) => setDraft((d) => ({ ...d, onceDate: v }))}
                placeholder="2026-12-20"
                placeholderTextColor={colors.textFaint}
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
          ) : null}

          {draft.tracking === 'checklist' ? (
            <View>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habits.checklistSteps')}
              </T>
              <TextInput
                value={draft.checklist}
                onChangeText={(v) => setDraft((d) => ({ ...d, checklist: v }))}
                placeholder={t('habits.checklistHint')}
                placeholderTextColor={colors.textFaint}
                multiline
                style={[styles.input, styles.textarea, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
              />
            </View>
          ) : null}

          <View style={[styles.inlineRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habits.startDate')}
              </T>
              <TextInput
                value={draft.startDate}
                onChangeText={(v) => setDraft((d) => ({ ...d, startDate: v }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textFaint}
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint} style={styles.fieldLabel}>
                {t('habits.endDate')}
              </T>
              <TextInput
                value={draft.endDate}
                onChangeText={(v) => setDraft((d) => ({ ...d, endDate: v }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textFaint}
                style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
              />
            </View>
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  orderRow: {
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  orderIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  badge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  emptyRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(4), flexDirection: 'row-reverse' },
  fieldLabel: { marginBottom: space(2) },
  textarea: { minHeight: 84, textAlignVertical: 'top' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, paddingHorizontal: space(3), paddingVertical: space(2.5), fontSize: 15 },
  wrap: { flexWrap: 'wrap', gap: space(2) },
  inlineRow: { gap: space(3) },
  builtinRow: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  deleteLink: { alignItems: 'center', paddingVertical: space(2) },
});
