import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Row, Screen, SectionHeader } from '../../src/components/layout';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { METHODS } from '../../src/lib/prayer';
import { buildStatsReport } from '../../src/lib/statsExport';
import { saveTextFile } from '../../src/lib/download';
import { dayKey } from '../../src/lib/format';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const eraseAll = useStore((s) => s.eraseAll);
  const reminders = useStore((s) => s.reminders);
  const [nameOpen, setNameOpen] = useState(false);
  const [name, setName] = useState(settings.firstName);
  const ready = useStore((s) => s.ready);
  const nameTouched = useRef(false);
  // The name is stored in the database and read after the first render; without
  // this the field opened empty on launch and saving wiped the saved name.
  useEffect(() => {
    if (!ready || nameTouched.current) return;
    setName(settings.firstName);
  }, [ready, settings.firstName]);
  const [resetOpen, setResetOpen] = useState(false);

  const exportStats = async () => {
    try {
      const report = await buildStatsReport(30, lang);
      await saveTextFile(`ward-stats-${dayKey()}.txt`, report);
    } catch {
      // silent: the file simply is not produced
    }
  };

  const initial = settings.firstName.trim() ? settings.firstName.trim().slice(0, 1) : '';
  const themeLabel =
    settings.theme === 'light' ? t('onb.themeLight') : settings.theme === 'dark' ? t('onb.themeDark') : t('onb.themeSystem');
  const methodLabel = t(METHODS.find((m) => m.key === settings.method)?.labelKey ?? 'settings.method.egyptian');

  const notifToggles = [settings.prayerReminders, settings.adhkarReminders, settings.wirdReminder, settings.beforePrayerReminder, settings.fastingReminder, settings.dailySummary];
  const notifOn = notifToggles.filter(Boolean).length;
  const notifLabel = !settings.notifications
    ? t('notif.off')
    : notifOn === notifToggles.length
      ? t('notif.allOn')
      : t('notif.someOn').replace('{n}', String(notifOn)).replace('{t}', String(notifToggles.length));

  return (
    <Screen>
      <View style={styles.header}>
        <T variant="h1" weight="semibold">
          {t('profile.title')}
        </T>
      </View>

      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        <Card>
          <Pressable onPress={() => setNameOpen(true)} style={[styles.identity, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
              {initial ? (
                <T variant="h2" weight="semibold" color={colors.primary}>
                  {initial}
                </T>
              ) : (
                <Icon name="user" size={22} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <T variant="title" weight="semibold">
                {settings.firstName.trim() || t('profile.guest')}
              </T>
              <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                {t('profile.dataNote')}
              </T>
            </View>
            <Icon name="edit" size={17} color={colors.textFaint} />
          </Pressable>
        </Card>

        <View>
          <SectionHeader title={t('profile.settings')} />
          <Card padded={false}>
            <Row icon="globe" label={t('profile.language')} value={lang === 'ar' ? 'العربية' : 'English'} onPress={() => router.push('/settings/appearance')} />
            <Row icon="moon" label={t('profile.theme')} value={themeLabel} onPress={() => router.push('/settings/appearance')} />
            <Row icon="download" label={t('library.title')} sub={t('library.subtitle')} onPress={() => router.push('/library')} />
            <Row icon="beads" label={t('listening.title')} sub={t('listening.subtitle')} onPress={() => router.push('/listening')} />
            <Row icon="edit" label={t('fonts.open')} onPress={() => router.push('/settings/fonts')} />
            <Row icon="location" label={t('profile.location')} sub={`${settings.city} · ${methodLabel}`} onPress={() => router.push('/settings/location')} />
            <Row icon="bell" label={t('profile.notifications')} value={notifLabel} onPress={() => router.push('/settings/notifications')} />
            <Row icon="clock" label={t('profile.reminders')} value={reminders.length ? `${reminders.length}` : undefined} onPress={() => router.push('/settings/reminders')} />
            <Row icon="star" label={t('profile.goals')} onPress={() => router.push('/settings/goals')} />
            <Row icon="list" label={t('profile.activities')} onPress={() => router.push('/habits')} />
            <Row icon="database" label={t('profile.backup')} onPress={() => router.push('/settings/backup')} />
            <Row icon="user" label={t('account.title')} onPress={() => router.push('/settings/account')} />
            <Row icon="share" label={t('sync.title')} onPress={() => router.push('/settings/sync')} />
            <Row icon="info" label={t('privacy.title')} onPress={() => router.push('/settings/privacy')} />
            <Row icon="database" label={t('storage.title')} onPress={() => router.push('/settings/storage')} />
            <Row icon="share" label={t('profile.export')} onPress={exportStats} last />
          </Card>
        </View>

        <View>
          <SectionHeader title={t('profile.about')} />
          <Card padded={false}>
            <Row icon="info" label={t('profile.about')} sub={`${t('profile.version')} ${Constants.expoConfig?.version ?? '1.0.0'}`} onPress={() => router.push('/settings/about')} />
            <Row icon="trash" label={t('profile.reset')} destructive onPress={() => setResetOpen(true)} last />
          </Card>
        </View>
      </View>

      <Sheet open={nameOpen} onClose={() => setNameOpen(false)} title={t('profile.name')}>
        <TextInput
          value={name}
          onChangeText={(v) => {
            nameTouched.current = true;
            setName(v);
          }}
          placeholder={t('profile.name')}
          placeholderTextColor={colors.textFaint}
          style={[styles.input, { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left' }]}
        />
        <Pressable
          onPress={async () => {
            await updateSettings({ firstName: name.trim() });
            setNameOpen(false);
          }}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
        >
          <T variant="body" weight="semibold" color={colors.onPrimary}>
            {t('common.save')}
          </T>
        </Pressable>
      </Sheet>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} title={t('profile.reset')}>
        <T variant="body" color={colors.textMuted}>
          {t('profile.resetConfirm')}
        </T>
        <Pressable
          onPress={async () => {
            await eraseAll();
            setResetOpen(false);
            router.replace('/onboarding');
          }}
          style={[styles.primaryBtn, { backgroundColor: colors.error }]}
        >
          <T variant="body" weight="semibold" color="#fff">
            {t('common.confirm')}
          </T>
        </Pressable>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space(5), paddingBottom: space(4) },
  identity: { alignItems: 'center', gap: space(4) },
  avatar: { width: 56, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, height: 48, paddingHorizontal: space(4), fontFamily: 'PlexRegular', fontSize: 16 },
  primaryBtn: { marginTop: space(4), height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
