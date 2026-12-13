import React, { useCallback, useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { space } from '../../src/theme';
import { cloudProvider } from '../../src/cloud';
import { errorKeyFor, errorMessageKey, type ErrorKind } from '../../src/lib/errors';
import { restoreCloudSession, secureSessionStore } from '../../src/auth/session';
import { pendingCount } from '../../src/db/sync-ops';
import { dismissConflict, listConflicts, takeRemoteConflict, type StoredConflict } from '../../src/db/sync-apply';
import { loadSettingsRow } from '../../src/db/repositories';
import { syncOnce } from '../../src/sync/engine';
import { tableLabel } from '../../src/lib/data-export';

/**
 * Sync status (Stage 6 §7). It reports what is true right now: whether a backend
 * is configured, whether this device has an account, and how many local changes
 * are still waiting. Nothing here blocks tracking worship: the queue lives on the
 * device and the app works with it full.
 */
export default function SyncScreen() {
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const router = useRouter();
  const provider = cloudProvider();
  const [lastAt, setLastAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<ErrorKind | null>(null);
  const [pending, setPending] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<StoredConflict[]>([]);

  const refresh = useCallback(async () => {
    setPending(await pendingCount());
    setSignedIn(Boolean(await secureSessionStore.load()));
    setConflicts(await listConflicts());
    const sync = await loadSettingsRow();
    setLastAt(sync.syncLastAt ?? null);
    setLastError(sync.syncLastError as ErrorKind | null ?? null);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh().catch((e) => setMessage(t(errorKeyFor(e))));
    });
  }, [refresh, t]);

  const syncNow = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await restoreCloudSession(provider);
      const outcome = await syncOnce(provider);
      // syncOnce already stored the timestamp and the cursor; reflect them in the store
      // without writing settings again (a second write would fight the cursor).
      useStore.setState({ settings: { ...useStore.getState().settings, syncLastAt: outcome.at } });
      // A pull can change today's records, so the screens are reloaded from the store.
      const state = useStore.getState();
      await state.loadDay(state.date);
      await refresh();
      setMessage(
        t('sync.result', {
          pushed: outcome.pushed,
          written: outcome.written,
          conflicts: outcome.conflicts,
        }),
      );
    } catch (e) {
      setMessage(t(errorKeyFor(e)));
    } finally {
      setBusy(false);
    }
  };

  const resolve = async (conflict: StoredConflict, takeCloud: boolean) => {
    setBusy(true);
    try {
      if (takeCloud) await takeRemoteConflict(conflict);
      else await dismissConflict(conflict.id, conflict.remote.serverVersion);
      const state = useStore.getState();
      await state.loadDay(state.date);
      await refresh();
    } catch (e) {
      setMessage(t(errorKeyFor(e)));
    } finally {
      setBusy(false);
    }
  };

  const configured = provider.id !== 'none';
  const statusLabel = !configured ? t('sync.statusUnconfigured') : signedIn ? t('sync.statusSignedIn') : t('sync.statusGuest');

  return (
    <Screen>
      <PageHeader title={t('sync.title')} subtitle={t('sync.note')} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card style={{ gap: space(2) }}>
          <T variant="body" weight="semibold">
            {statusLabel}
          </T>
          <T variant="small" color={colors.textMuted}>
            {t('sync.pendingLine', { n: pending })}
          </T>
          <T variant="small" color={colors.textMuted}>
            {lastAt ? t('sync.lastAt', { at: lastAt.slice(0, 16).replace('T', ' ') }) : t('sync.never')}
          </T>
        </Card>

        {!configured ? (
          <Card style={{ gap: space(2) }}>
            <T variant="small" color={colors.textMuted}>
              {t('account.notConfiguredBody')}
            </T>
          </Card>
        ) : null}

        <View>
          <SectionHeader title={t('sync.actions')} />
          <Card style={{ gap: space(3) }}>
            <Button label={t('sync.now')} onPress={syncNow} disabled={busy || !configured || !signedIn} />
            <Button label={t('account.title')} variant="secondary" onPress={() => router.push('/settings/account')} />
          </Card>
        </View>

        {lastError ? <T variant="small" color={colors.textMuted}>{t(errorMessageKey(lastError))}</T> : null}
        {message ? (
          <T variant="small" color={colors.primary}>
            {message}
          </T>
        ) : null}

        {conflicts.length ? (
          <View>
            <SectionHeader title={t('sync.conflictsTitle')} />
            <Card style={{ gap: space(3) }}>
              <T variant="small" color={colors.textMuted}>
                {t('sync.conflictsBody', { n: conflicts.length })}
              </T>
              {conflicts.map((conflict) => (
                <View key={conflict.id} style={{ gap: space(1) }}>
                  <T variant="small" weight="medium">
                    {`${tableLabel(conflict.entityType, lang)} · ${conflict.entityId}`}
                  </T>
                  <View style={{ gap: space(1) }}>
                    <Button label={t('sync.keepLocal')} variant="secondary" onPress={() => resolve(conflict, false)} disabled={busy} />
                    <Button label={t('sync.takeRemote')} variant="ghost" onPress={() => resolve(conflict, true)} disabled={busy} />
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <T variant="tiny" color={colors.textFaint}>
          {t('sync.pullNote')}
        </T>
      </View>
    </Screen>
  );
}

