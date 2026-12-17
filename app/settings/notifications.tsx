import React from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { SwitchRow , Button } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import {
  getExactAlarmState,
  getPermissionState,
  getScheduledCount,
  openSystemSettings,
  requestExactAlarm,
  requestPermission,
  type ExactAlarmState,
  type PermState,
} from '../../src/lib/notifications';
import { Icon } from '../../src/components/Icon';
import { clock } from '../../src/lib/format';
import { PRAYER_KEYS, scheduleFor } from '../../src/lib/prayer';
import { planKahfReminders, SALAWAT_DELAY_MIN } from '../../src/lib/reminder-plan';
import { weekdayName } from '../../src/lib/hijri';

/**
 * The five salawat reminders as they will land today: each prayer's own time
 * plus the delay the plan uses, so the screen shows the real times rather than a
 * promise.
 */
function SalawatTimes() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const times = React.useMemo(() => {
    const sched = scheduleFor(new Date(), settings);
    return PRAYER_KEYS.map((key) => ({
      key,
      at: new Date(sched[key].getTime() + SALAWAT_DELAY_MIN * 60000),
    }));
  }, [settings]);
  const kahf = React.useMemo(
    () => (settings.kahfReminder ? planKahfReminders({ settings, lang, from: new Date(), days: 14 })[0] : undefined),
    [settings, lang],
  );

  return (
    <Card style={{ gap: space(2) }}>
      <T variant="small" weight="semibold">
        {t('notif.salawatTimes')}
      </T>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(2) }}>
        {times.map(({ key, at }) => (
          <View key={key} style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(1) }}>
            <T variant="tiny" color={colors.textMuted}>{t(`prayer.${key}`)}</T>
            <T variant="tiny" weight="medium" style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}>
              {clock(at, lang)}
            </T>
          </View>
        ))}
      </View>
      {kahf ? (
        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
          <T variant="tiny" color={colors.textMuted}>{t('notif.kahf')}</T>
          <T variant="tiny" weight="medium" style={{ fontVariant: ['tabular-nums'] }}>
            {`${weekdayName(kahf.at, lang)} ${clock(kahf.at, lang)}`}
          </T>
        </View>
      ) : null}
      {settings.notifications ? null : (
        <T variant="tiny" color={colors.warning}>
          {t('notif.salawatOff')}
        </T>
      )}
    </Card>
  );
}


function PermissionCard() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const [state, setState] = React.useState<PermState | null>(null);

  React.useEffect(() => {
    let alive = true;
    getPermissionState().then((v) => {
      if (alive) setState(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  const ask = async () => {
    const next = await requestPermission();
    await updateSettings({ notifAsked: true });
    setState(next);
  };

  // The system only offers its dialog once. After a refusal (or after we already
  // asked), point at the system settings instead of prompting again.
  const blocked = state === 'denied' || (state === 'undetermined' && settings.notifAsked);
  const howTo = Platform.OS === 'ios' ? t('notif.permHowIos') : t('notif.permHowAndroid');

  if (state === null) return null;

  const tone = state === 'granted' ? colors.success : blocked ? colors.warning : colors.primary;

  return (
    <Card style={{ gap: space(2) }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
        <Icon name={state === 'granted' ? 'check' : 'bell'} size={16} color={tone} />
        <T variant="body" style={{ flex: 1, fontWeight: '600' }}>
          {state === 'granted'
            ? t('notif.permGranted')
            : state === 'unsupported'
              ? t('notif.permWeb')
              : blocked
                ? t('notif.permDenied')
                : t('notif.permAsk')}
        </T>
      </View>
      <T variant="small" color={colors.textMuted}>
        {state === 'granted'
          ? t('notif.permGrantedSub')
          : state === 'unsupported'
            ? t('notif.permWebSub')
            : blocked
              ? t('notif.permDeniedSub')
              : t('notif.permAskSub')}
      </T>
      {blocked ? (
        <>
          <T variant="small" color={colors.textMuted}>
            {howTo}
          </T>
          <Button label={t('notif.permOpen')} variant="secondary" onPress={openSystemSettings} />
        </>
      ) : null}
      {state === 'undetermined' && !settings.notifAsked ? (
        <Button label={t('notif.permAskBtn')} onPress={ask} />
      ) : null}
    </Card>
  );
}

/**
 * Android 12 and later can hold an alarm back to save battery unless the app is
 * allowed exact alarms. The card only exists where that permission does, and it
 * takes him straight to the system screen that grants it.
 */
function ExactAlarmCard() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const [state, setState] = React.useState<ExactAlarmState | null>(null);

  React.useEffect(() => {
    let alive = true;
    getExactAlarmState().then((v) => {
      if (alive) setState(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (state === null || state === 'unsupported') return null;
  const granted = state === 'granted';

  return (
    <Card style={{ gap: space(2) }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(2) }}>
        <Icon name={granted ? 'check' : 'bell'} size={16} color={granted ? colors.success : colors.warning} />
        <T variant="body" style={{ flex: 1, fontWeight: '600' }}>
          {granted ? t('notif.exactGranted') : t('notif.exactDenied')}
        </T>
      </View>
      <T variant="small" color={colors.textMuted}>
        {granted ? t('notif.exactGrantedSub') : t('notif.exactDeniedSub')}
      </T>
      {granted ? null : (
        <Button
          label={t('notif.exactOpen')}
          variant="secondary"
          onPress={async () => setState(await requestExactAlarm())}
        />
      )}
    </Card>
  );
}

export default function NotificationSettings() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const [live, setLive] = React.useState<number | null>(null);

  // What the OS actually holds, read back from the system rather than assumed.
  React.useEffect(() => {
    let alive = true;
    getScheduledCount().then((n) => {
      if (alive) setLive(n);
    });
    return () => {
      alive = false;
    };
  }, [settings.notifLastRun, settings.notifications]);

  // Scheduling happens in one place only: updateSettings, which passes every
  // reminder, habit and routine. Calling rescheduleAll here as well used to
  // cancel the habit and routine reminders the first call had just scheduled.
  const save = async (patch: Parameters<typeof updateSettings>[0]) => {
    await updateSettings(patch);
  };

  const scheduledNow = live ?? settings.notifScheduledCount;

  return (
    <Screen>
      <PageHeader title={t('profile.notifications')} subtitle={t('notif.note')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <PermissionCard />
        <ExactAlarmCard />
        <Card>
          <SwitchRow
            label={t('notif.master')}
            sub={t('notif.masterSub')}
            value={settings.notifications}
            onValueChange={(v) => save({ notifications: v })}
          />
        </Card>

        <View>
          <SectionHeader title={t('profile.notifications')} />
          <Card style={{ opacity: settings.notifications ? 1 : 0.5 }}>
            <SwitchRow label={t('notif.prayers')} value={settings.prayerReminders} onValueChange={(v) => save({ prayerReminders: v })} />
            <SwitchRow
              label={t('notif.salawat')}
              sub={t('notif.salawatSub')}
              value={settings.salawatReminders}
              onValueChange={(v) => save({ salawatReminders: v })}
            />
            <SwitchRow
              label={t('notif.kahf')}
              sub={t('notif.kahfSub')}
              value={settings.kahfReminder}
              onValueChange={(v) => save({ kahfReminder: v })}
            />
            <SwitchRow label={t('notif.adhkar')} value={settings.adhkarReminders} onValueChange={(v) => save({ adhkarReminders: v })} />
            <SwitchRow label={t('notif.wird')} value={settings.wirdReminder} onValueChange={(v) => save({ wirdReminder: v })} />
            <SwitchRow
              label={t('notif.beforePrayer')}
              sub={t('notif.beforePrayerSub')}
              value={settings.beforePrayerReminder}
              onValueChange={(v) => save({ beforePrayerReminder: v })}
            />
            <SwitchRow
              label={t('notif.fasting')}
              sub={t('notif.fastingSub')}
              value={settings.fastingReminder}
              onValueChange={(v) => save({ fastingReminder: v })}
            />
            <SwitchRow
              label={t('notif.summary')}
              sub={t('notif.summarySub')}
              value={settings.dailySummary}
              onValueChange={(v) => save({ dailySummary: v })}
            />
          </Card>
        </View>

        {settings.salawatReminders || settings.kahfReminder ? (
          <View>
            <SectionHeader title={t('notif.salawat')} />
            <SalawatTimes />
          </View>
        ) : null}

        <View>
          <SectionHeader title={t('notif.diagnostics')} />
          <Card style={{ gap: space(2) }}>
            <T variant="body" weight="medium">
              {scheduledNow > 0 ? t('notif.diagnosticsCount', { n: scheduledNow }) : t('notif.diagNone')}
            </T>
            <T variant="tiny" color={colors.textMuted}>
              {t('notif.diagnosticsSub')}
            </T>
            <T variant="tiny" color={settings.notifSkipped > 0 ? colors.warning : colors.textFaint}>
              {t('notif.diagnosticsSkipped', { n: settings.notifSkipped })}
            </T>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.quietHours')} />
          <Card>
            <View style={[styles.quietRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="medium">
                  {t('profile.quietHours')}
                </T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {t('notif.quietSub')}
                </T>
              </View>
              <TextInput
                value={settings.quietStart}
                onChangeText={(v) => save({ quietStart: v })}
                style={[styles.timeInput, { borderColor: colors.border, color: colors.text }]}
                keyboardType="numbers-and-punctuation"
              />
              <TextInput
                value={settings.quietEnd}
                onChangeText={(v) => save({ quietEnd: v })}
                style={[styles.timeInput, { borderColor: colors.border, color: colors.text }]}
                keyboardType="numbers-and-punctuation"
              />
            </View>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  quietRow: { alignItems: 'center', gap: space(2) },
  timeInput: { width: 66, height: 40, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, textAlign: 'center', fontFamily: 'PlexMedium', fontSize: 14 },
});
