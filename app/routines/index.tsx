import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button, Pill } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { Meter } from '../../src/components/Bars';
import { radius, space } from '../../src/theme';
import { dayKey, latinDigits, num, percentLabel } from '../../src/lib/format';
import { routineProgress, routineRunsOn } from '../../src/lib/routines';

const WEEK_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function RoutinesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const routines = useStore((s) => s.routines);
  const routineSteps = useStore((s) => s.routineSteps);
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const addRoutine = useStore((s) => s.addRoutine);

  const [open, setOpen] = useState(false);
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [time, setTime] = useState('');

  const todayKey = dayKey(new Date());

  const rows = useMemo(
    () =>
      routines.map((routine) => {
        const steps = routineSteps.filter((s) => s.routineId === routine.id);
        const progress = routineProgress({ steps, activities, records });
        return { routine, steps, progress, runsToday: routineRunsOn(routine, todayKey) };
      }),
    [routines, routineSteps, activities, records, todayKey],
  );

  const create = async () => {
    const title = nameAr.trim();
    if (!title) return;
    const routine = await addRoutine({
      nameAr: title,
      nameEn: nameEn.trim() || title,
      descAr: null,
      descEn: null,
      icon: 'list',
      preferredTime: time.trim() || null,
      reminderTime: time.trim() || null,
      activeDays: days.length ? days.join(',') : null,
      enabled: true,
      sortOrder: routines.length,
    });
    setOpen(false);
    setNameAr('');
    setNameEn('');
    setDays([]);
    setTime('');
    router.push(`/routines/${routine.id}`);
  };

  return (
    <Screen>
      <PageHeader title={t('routines.title')} subtitle={t('routines.subtitle')} />

      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <View>
          <SectionHeader title={t('routines.mine')} action={t('routines.new')} onAction={() => setOpen(true)} />
          <Card padded={false}>
            {rows.length === 0 ? (
              <Pressable onPress={() => setOpen(true)} style={styles.empty}>
                <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="plus" size={16} color={colors.primary} />
                </View>
                <T variant="small" color={colors.textMuted} style={{ flex: 1 }}>
                  {t('routines.empty')}
                </T>
              </Pressable>
            ) : (
              rows.map(({ routine, steps, progress, runsToday }, i) => (
                <Pressable
                  key={routine.id}
                  onPress={() => router.push(`/routines/${routine.id}`)}
                  style={[
                    styles.row,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  ]}
                >
                  <View style={[styles.badge, { backgroundColor: progress.status === 'completed' ? colors.primary : colors.primarySoft }]}>
                    <Icon name="list" size={15} color={progress.status === 'completed' ? colors.onPrimary : colors.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={[styles.line, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <T variant="body" weight="medium" style={{ flex: 1 }}>
                        {lang === 'ar' ? routine.nameAr : routine.nameEn || routine.nameAr}
                      </T>
                      <T variant="tiny" color={colors.textFaint}>
                        {`${num(progress.done, lang)} / ${num(progress.total, lang)}`}
                      </T>
                    </View>
                    <Meter percent={progress.percent} height={4} />
                    <T variant="tiny" color={colors.textFaint}>
                      {runsToday ? `${percentLabel(progress.percent, lang)} · ${t('routines.today')}` : t('routines.notToday')}
                      {steps.length ? '' : ` · ${t('routines.noSteps')}`}
                    </T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                </Pressable>
              ))
            )}
          </Card>
        </View>
      </View>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('routines.new')}
        footer={<Button label={t('common.save')} onPress={create} disabled={!nameAr.trim()} />}
      >
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.label}>
              {t('habits.nameAr')}
            </T>
            <TextInput
              value={nameAr}
              onChangeText={setNameAr}
              placeholder={t('routines.namePlaceholder')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'right' }]}
            />
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.label}>
              {t('habits.nameEn')}
            </T>
            <TextInput
              value={nameEn}
              onChangeText={setNameEn}
              placeholder={t('habits.nameEn')}
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
            />
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.label}>
              {t('routines.activeDays')}
            </T>
            <View style={[styles.wrap, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {(lang === 'ar' ? WEEK_AR : WEEK_EN).map((name, idx) => {
                const on = days.includes(idx);
                return (
                  <Pill
                    key={name}
                    label={name}
                    active={on}
                    onPress={() => setDays((d) => (on ? d.filter((x) => x !== idx) : [...d, idx].sort()))}
                  />
                );
              })}
            </View>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
              {t('routines.daysHint')}
            </T>
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint} style={styles.label}>
              {t('routines.preferredTime')}
            </T>
            <TextInput
              value={time}
              onChangeText={setTime}
              placeholder="06:30"
              placeholderTextColor={colors.textFaint}
              style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: 'left' }]}
            />
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
              {`${latinDigits('')}${t('routines.timeHint')}`}
            </T>
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  badge: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: space(3), padding: space(4), flexDirection: 'row' },
  line: { alignItems: 'center', gap: space(2) },
  label: { marginBottom: space(2) },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), paddingVertical: space(2.5) },
  wrap: { flexWrap: 'wrap', gap: space(2) },
});
