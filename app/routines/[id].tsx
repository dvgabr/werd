import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { Meter } from '../../src/components/Bars';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { dayKey, latinDigits, num, percentLabel } from '../../src/lib/format';
import { completionPercent } from '../../src/lib/habits';
import { routineProgress } from '../../src/lib/routines';

/**
 * One routine: its ordered steps, each tied to a real activity record for today,
 * plus the overall completion written to routine_records.
 */
export default function RoutineDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const routines = useStore((s) => s.routines);
  const routineSteps = useStore((s) => s.routineSteps);
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const toggleActivity = useStore((s) => s.toggleActivity);
  const setActivityValue = useStore((s) => s.setActivityValue);
  const saveRoutineSteps = useStore((s) => s.saveRoutineSteps);
  const setRoutineStatus = useStore((s) => s.setRoutineStatus);
  const removeRoutine = useStore((s) => s.removeRoutine);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const routine = routines.find((r) => r.id === params.id) ?? null;
  const steps = useMemo(
    () => routineSteps.filter((s) => s.routineId === params.id).sort((a, b) => a.sortOrder - b.sortOrder),
    [routineSteps, params.id],
  );
  const todayKey = dayKey(new Date());
  const progress = routineProgress({ steps, activities, records });

  if (!routine) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <PageHeader title={t('routines.title')} />
        <View style={{ paddingHorizontal: space(5), paddingTop: space(8) }}>
          <T variant="body" color={colors.textMuted} align="center">
            {t('routines.missing')}
          </T>
        </View>
      </View>
    );
  }

  const stepActivity = (activityId: string) => activities.find((a) => a.id === activityId) ?? null;
  const move = async (index: number, delta: number) => {
    const ids = steps.map((s) => s.activityId);
    const next = [...ids];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await saveRoutineSteps(routine.id, next);
  };
  const addStep = async (activityId: string) => {
    if (steps.some((s) => s.activityId === activityId)) return;
    await saveRoutineSteps(routine.id, [...steps.map((s) => s.activityId), activityId]);
    setPickerOpen(false);
  };
  const removeStep = async (activityId: string) => {
    await saveRoutineSteps(routine.id, steps.filter((s) => s.activityId !== activityId).map((s) => s.activityId));
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <PageHeader
        title={lang === 'ar' ? routine.nameAr : routine.nameEn || routine.nameAr}
        subtitle={routine.preferredTime ? `${t('routines.preferredTime')} ${routine.preferredTime}` : t('routines.subtitle')}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(10), gap: space(4) }}>
        <Card style={{ gap: space(3) }}>
          <View style={[styles.line, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <T variant="small" weight="medium" style={{ flex: 1 }}>
              {t('routines.today')}
            </T>
            <T variant="tiny" color={colors.textMuted}>
              {`${num(progress.done, lang)} / ${num(progress.total, lang)} · ${percentLabel(progress.percent, lang)}`}
            </T>
          </View>
          <Meter percent={progress.percent} height={6} />
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
            <Button
              label={progress.status === 'completed' ? t('routines.reopen') : t('routines.complete')}
              onPress={() => setRoutineStatus(routine.id, todayKey, progress.status === 'completed' ? 'partial' : 'completed')}
              disabled={progress.total === 0}
            />
          </View>
        </Card>

        <View>
          <SectionHeader title={t('routines.steps')} action={t('routines.addStep')} onAction={() => setPickerOpen(true)} />
          <Card padded={false}>
            {steps.length === 0 ? (
              <View style={{ padding: space(4) }}>
                <T variant="small" color={colors.textFaint}>
                  {t('routines.noSteps')}
                </T>
              </View>
            ) : (
              steps.map((step, index) => {
                const activity = stepActivity(step.activityId);
                if (!activity) {
                  return (
                    <View key={step.id} style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                        {t('routines.missingActivity')}
                      </T>
                      <Pressable onPress={() => removeStep(step.activityId)} hitSlop={8}>
                        <Icon name="close" size={14} color={colors.textFaint} />
                      </Pressable>
                    </View>
                  );
                }
                const percent = completionPercent(activity, records[activity.id]);
                const done = percent >= 100;
                return (
                  <View
                    key={step.id}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        if (activity.tracking === 'boolean') toggleActivity(activity.id);
                        else setActivityValue(activity.id, done ? 0 : activity.target);
                      }}
                      style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
                      accessibilityRole="button"
                      accessibilityLabel={lang === 'ar' ? activity.titleAr : activity.titleEn}
                    >
                      <View style={[styles.check, { borderColor: done ? colors.primary : colors.border, backgroundColor: done ? colors.primary : 'transparent' }]}>
                        {done ? <Icon name="check" size={12} color={colors.onPrimary} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <T variant="body" weight="medium" color={done ? colors.textMuted : colors.text}>
                          {lang === 'ar' ? activity.titleAr : activity.titleEn}
                        </T>
                        <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                          {`${latinDigits(String(Math.round(percent)))}%`}
                        </T>
                      </View>
                    </Pressable>
                    <Pressable onPress={() => move(index, -1)} hitSlop={6} disabled={index === 0} style={{ opacity: index === 0 ? 0.3 : 1, padding: 2 }}>
                      <Icon name="chevron" size={14} color={colors.textFaint} />
                    </Pressable>
                    <Pressable onPress={() => move(index, 1)} hitSlop={6} disabled={index === steps.length - 1} style={{ opacity: index === steps.length - 1 ? 0.3 : 1, padding: 2 }}>
                      <Icon name="chevron" size={14} color={colors.textFaint} flip />
                    </Pressable>
                  </View>
                );
              })
            )}
          </Card>
        </View>

        <View style={{ gap: space(3) }}>
          {confirmRemove ? (
            <Button label={t('common.confirm')} variant="ghost" onPress={async () => { await removeRoutine(routine.id); router.replace('/routines'); }} />
          ) : (
            <Pressable onPress={() => setConfirmRemove(true)} style={{ alignItems: 'center' }}>
              <T variant="small" color={colors.error}>
                {t('routines.remove')}
              </T>
            </Pressable>
          )}
          {confirmRemove ? (
            <T variant="tiny" color={colors.textFaint} align="center">
              {t('routines.removeConfirm')}
            </T>
          ) : null}
        </View>
      </ScrollView>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('routines.addStep')}>
        <ScrollView style={{ maxHeight: 420 }}>
          {activities
            .filter((a) => !a.archived)
            .map((a) => {
              const added = steps.some((s) => s.activityId === a.id);
              return (
                <Pressable
                  key={a.id}
                  onPress={() => addStep(a.id)}
                  disabled={added}
                  style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row', opacity: added ? 0.4 : 1 }]}
                >
                  <T variant="small" style={{ flex: 1 }}>
                    {lang === 'ar' ? a.titleAr : a.titleEn}
                  </T>
                  {added ? <T variant="tiny" color={colors.textFaint}>{t('routines.alreadyAdded')}</T> : <Icon name="plus" size={14} color={colors.primary} />}
                </Pressable>
              );
            })}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { alignItems: 'center', gap: space(2) },
  row: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
