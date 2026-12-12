import React, { useCallback, useEffect, useState } from 'react';
import { TextInput, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { space } from '../../src/theme';
import { cloudProvider } from '../../src/cloud';
import { errorKeyFor } from '../../src/lib/errors';
import { secureSessionStore, type StoredSession } from '../../src/auth/session';
import { exportBackup } from '../../src/db/backup';
import { enqueueMany, pendingCount } from '../../src/db/sync-ops';
import { migrationOps, verifyCounts } from '../../src/sync/migrate';

/**
 * Account (Stage 6 Phase B). Optional by design: the app is fully usable as a
 * guest, and this screen says so before asking for anything. When the build has
 * no backend configured it says that too, instead of showing a login that cannot
 * work.
 */
export default function AccountScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const provider = cloudProvider();
  const [session, setSession] = useState<StoredSession | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(0);

  const refresh = useCallback(async () => {
    const stored = await secureSessionStore.load();
    if (stored && provider.id !== 'none') {
      // Re-attach the session kept in secure storage after an app restart.
      const restored = await provider.auth
        .restore({ access: stored.accessToken, refresh: stored.refreshToken, expiresAt: stored.expiresAt })
        .catch(() => null);
      if (!restored) await secureSessionStore.clear();
      setSession(restored ? stored : null);
    } else {
      setSession(stored);
    }
    setPending(await pendingCount());
  }, [provider]);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, [refresh]);

  const fail = (e: unknown) => t(errorKeyFor(e));

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(fail(e));
    } finally {
      setBusy(false);
    }
  };

  const signIn = () =>
    run(async () => {
      const result = await provider.auth.signIn(email.trim(), password);
      await secureSessionStore.save({
        accessToken: result.tokens?.access ?? '',
        refreshToken: result.tokens?.refresh ?? '',
        expiresAt: result.expiresAt ? Date.parse(result.expiresAt) : null,
        userId: result.userId,
        email: result.email,
      });
      setPassword('');
      await refresh();
      setMessage(t('account.signedIn'));
    });

  const signUp = () =>
    run(async () => {
      const result = await provider.auth.signUp(email.trim(), password);
      await secureSessionStore.save({
        accessToken: result.tokens?.access ?? '',
        refreshToken: result.tokens?.refresh ?? '',
        expiresAt: result.expiresAt ? Date.parse(result.expiresAt) : null,
        userId: result.userId,
        email: result.email,
      });
      setPassword('');
      await refresh();
      setMessage(t('account.created'));
    });

  const signOut = () =>
    run(async () => {
      await provider.auth.signOut();
      await secureSessionStore.clear();
      await refresh();
      setMessage(t('account.signedOut'));
    });

  const deleteAccount = () =>
    run(async () => {
      await provider.auth.deleteAccount();
      await secureSessionStore.clear();
      await refresh();
      setMessage(t('account.deleted'));
    });

  /** Uploads the guest's local records: safety copy first, then rows, then a count check. */
  const migrate = () =>
    run(async () => {
      const backup = await exportBackup();
      const ops = migrationOps({ tables: backup.tables as Record<string, Record<string, unknown>[]>, now: new Date().toISOString() });
      await enqueueMany(ops);
      const expected: Record<string, number> = {};
      for (const op of ops) expected[op.entityType] = (expected[op.entityType] ?? 0) + 1;
      const result = await provider.store.push(ops);
      const accepted: Record<string, number> = {};
      for (const op of ops) {
        if (result.accepted.includes(op.id)) accepted[op.entityType] = (accepted[op.entityType] ?? 0) + 1;
      }
      const check = verifyCounts(expected, accepted);
      await refresh();
      setMessage(check.ok ? t('account.migrated', { n: ops.length }) : t('account.migratePartial'));
    });

  if (provider.id === 'none') {
    return (
      <Screen>
        <PageHeader title={t('account.title')} />
        <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
          <Card style={{ gap: space(2) }}>
            <T variant="body" weight="semibold">
              {t('account.notConfiguredTitle')}
            </T>
            <T variant="small" color={colors.textMuted}>
              {t('account.notConfiguredBody')}
            </T>
          </Card>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader title={t('account.title')} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        {session ? (
          <Card style={{ gap: space(2) }}>
            <T variant="body" weight="semibold">
              {session.email ?? t('account.signedInShort')}
            </T>
            <T variant="small" color={colors.textMuted}>
              {t('account.localStays')}
            </T>
            <Button label={t('account.signOut')} variant="secondary" onPress={signOut} disabled={busy} />
          </Card>
        ) : (
          <Card style={{ gap: space(3) }}>
            <T variant="small" color={colors.textMuted}>
              {t('account.guestNote')}
            </T>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={t('account.email')}
              placeholderTextColor={colors.textFaint}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={t('account.password')}
              placeholderTextColor={colors.textFaint}
              secureTextEntry
              style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            />
            <Button label={t('account.signIn')} onPress={signIn} disabled={busy || !email.trim() || !password} />
            <Button label={t('account.create')} variant="secondary" onPress={signUp} disabled={busy || !email.trim() || !password} />
            <Button
              label={t('account.reset')}
              variant="ghost"
              onPress={() => run(async () => {
                await provider.auth.requestPasswordReset(email.trim());
                setMessage(t('account.resetSent'));
              })}
              disabled={busy || !email.trim()}
            />
          </Card>
        )}

        {message ? (
          <T variant="small" color={colors.primary}>
            {message}
          </T>
        ) : null}

        {session ? (
          <View>
            <SectionHeader title={t('account.data')} />
            <Card style={{ gap: space(2) }}>
              <T variant="small" color={colors.textMuted}>
                {t('account.pendingLocal', { n: pending })}
              </T>
              <Button label={t('account.upload')} onPress={migrate} disabled={busy} />
              <Button label={t('account.syncScreen')} variant="secondary" onPress={() => router.push('/settings/sync')} />
            </Card>
          </View>
        ) : null}

        {session ? (
          <View>
            <SectionHeader title={t('account.danger')} />
            <Card style={{ gap: space(2) }}>
              <T variant="small" color={colors.textMuted}>
                {t('account.deleteBody')}
              </T>
              <Button label={t('account.delete')} variant="secondary" onPress={deleteAccount} disabled={busy} />
            </Card>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: space(3),
    fontFamily: 'PlexRegular',
    fontSize: 16,
  },
});
