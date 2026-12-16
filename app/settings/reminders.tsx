import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Button, SwitchRow } from '../../src/components/controls';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { uid } from '../../src/lib/format';
import { reminderDaysLabel } from '../../src/lib/notifications';
import { isOfferedNow } from '../../src/lib/sunnah';
import type { Reminder } from '../../src/types';

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday first, as the Arabic week reads

export default function RemindersSettings() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const activities = useStore((s) => s.activities);
  const settings = useStore((s) => s.settings);
  const reminders = useStore((s) => s.reminders);
  const saveReminder = useStore((s) => s.saveReminder);
  const removeReminder = useStore((s) => s.removeReminder);

  const [editing, setEditing] = useState<Reminder | null>(null);
  const [time, setTime] = useState('08:00');
  const [days, setDays] = useState<number[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState('');

  const list = useMemo(
    () => activities.filter((a) => !a.archived && a.enabled && isOfferedNow(a, new Date(), settings)),
    [activities, settings],
  );
  const byActivity = useMemo(() => {
    const map = new Map<string, Reminder[]>();
    for (const r of reminders) {
      const arr = map.get(r.activityId) ?? [];
      arr.push(r);
      map.set(r.activityId, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [reminders]);

  const openNew = (activityId: string) => {
    setEditing({ id: uid('rem'), activityId, time: '08:00', days: null, enabled: true });
    setTime('08:00');
    setDays([]);
    setEnabled(true);
    setError('');
  };

  const openExisting = (r: Reminder) => {
    setEditing(r);
    setTime(r.time);
    setDays(r.days ? r.days.split(',').map(Number) : []);
    setEnabled(r.enabled);
    setError('');
  };

  const close = () => {
    setEditing(null);
    setError('');
  };

  const validTime = /^([01]?\d|2[0-3]):[0-5]\d$/.test(time.trim());

  const save = async () => {
    if (!editing) return;
    if (!validTime) {
      setError(t('reminders.invalid'));
      return;
    }
    const [h, m] = time.trim().split(':');
    const normalized = `${h.padStart(2, '0')}:${m}`;
    await saveReminder({
      ...editing,
      time: normalized,
      days: days.length ? [...days].sort((a, b) => a - b).join(',') : null,
      enabled,
    });
    close();
  };

  const remove = async () => {
    if (!editing) return;
    const id = editing.id;
    const doRemove = async () => {
      await removeReminder(id);
      close();
    };
    if (Platform.OS === 'web') {
      await doRemove();
      return;
    }
    Alert.alert(t('reminders.delete'), t('reminders.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.confirm'), style: 'destructive', onPress: doRemove },
    ]);
  };

  const activityOf = (id: string) => activities.find((a) => a.id === id);

  return (
    <Screen>
      <PageHeader title={t('reminders.title')} subtitle={t('reminders.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card tone="primarySoft" style={{ borderColor: 'transparent' }}>
          <View style={[styles.hintRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Icon name="info" size={14} color={colors.primary} />
            <T variant="tiny" color={colors.textMuted} style={{ flex: 1 }}>
              {t('reminders.hint')}
            </T>
          </View>
        </Card>

        <SectionHeader title={t('reminders.activities')} />
        {list.map((a) => {
          const own = byActivity.get(a.id) ?? [];
          return (
            <Card key={a.id}>
              <View style={[styles.rowHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <T variant="body" weight="medium" style={{ flex: 1 }} numberOfLines={1}>
                  {lang === 'ar' ? a.titleAr : a.titleEn}
                </T>
                <Pressable onPress={() => openNew(a.id)} hitSlop={8} style={[styles.addBtn, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel={`${t('reminders.add')} — ${a.titleAr}`}>
                  <Icon name="plus" size={13} color={colors.primary} />
                  <T variant="tiny" weight="medium" color={colors.primary}>
                    {t('reminders.add')}
                  </T>
                </Pressable>
              </View>
              {own.length ? (
                <View style={[styles.chips, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  {own.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => openExisting(r)}
                      style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surfaceAlt, opacity: r.enabled ? 1 : 0.5 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.time} · ${reminderDaysLabel(r.days, lang)}`}
                    >
                      <Icon name="bell" size={12} color={r.enabled ? colors.primary : colors.textFaint} />
                      <T variant="tiny" weight="medium" color={r.enabled ? colors.text : colors.textFaint} style={{ writingDirection: 'ltr' }}>
                        {`${r.time} · ${reminderDaysLabel(r.days, lang)}`}
                      </T>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
                  {t('reminders.empty')}
                </T>
              )}
            </Card>
          );
        })}
      </View>

      <Sheet
        open={editing !== null}
        onClose={close}
        title={editing ? (lang === 'ar' ? activityOf(editing.activityId)?.titleAr ?? '' : activityOf(editing.activityId)?.titleEn ?? '') : ''}
      >
        <View style={{ gap: space(4) }}>
          <View>
            <T variant="tiny" color={colors.textFaint}>
              {t('reminders.time')}
            </T>
            <TextInput
              value={time}
              onChangeText={(v) => {
                setTime(v);
                setError('');
              }}
              placeholder="08:00"
              placeholderTextColor={colors.textFaint}
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
              style={[styles.timeInput, { borderColor: error ? colors.error : colors.border, color: colors.text }]}
              accessibilityLabel={t('reminders.time')}
            />
            {error ? (
              <T variant="tiny" color={colors.error} style={{ marginTop: space(1) }}>
                {error}
              </T>
            ) : null}
          </View>

          <View>
            <T variant="tiny" color={colors.textFaint}>
              {t('reminders.days')}
            </T>
            <View style={[styles.dayRow, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(2) }]}>
              {WEEK_ORDER.map((d) => {
                const on = days.includes(d);
                return (
                  <Pressable
                    key={d}
                    onPress={() => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))}
                    style={[styles.dayCell, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={lang === 'ar' ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}
                  >
                    <T variant="tiny" weight={on ? 'semibold' : 'regular'} color={on ? colors.onPrimary : colors.textMuted}>
                      {lang === 'ar' ? ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'][d] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
              {days.length ? reminderDaysLabel(days.join(','), lang) : t('reminders.everyDay')}
            </T>
          </View>

          <SwitchRow label={t('reminders.enabled')} value={enabled} onValueChange={setEnabled} />

          <View style={{ gap: space(2) }}>
            <Button label={t('reminders.save')} onPress={save} />
            {editing && byActivity.get(editing.activityId)?.some((r) => r.id === editing.id) ? (
              <Button label={t('reminders.delete')} variant="ghost" onPress={remove} />
            ) : null}
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hintRow: { alignItems: 'center', gap: space(2) },
  rowHead: { alignItems: 'center', gap: space(2) },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space(2.5), paddingVertical: space(1.5), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  chips: { flexWrap: 'wrap', gap: space(2), marginTop: space(3) },
  dayRow: { gap: space(1.5) },
  dayCell: { flex: 1, height: 42, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: space(2.5), paddingVertical: space(1.5), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  timeInput: { height: 46, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), marginTop: space(2), fontFamily: 'PlexMedium', fontSize: 18, textAlign: 'center', writingDirection: 'ltr' },
});
