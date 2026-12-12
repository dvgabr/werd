import React, { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { space } from '../../src/theme';
import {
  BackupError,
  countRows,
  exportBackup,
  readBackup,
  restoreBackup,
  totalRows,
  type BackupFile,
} from '../../src/db/backup';
import { incompleteTables } from '../../src/db/backup-format';
import { errorKeyFor } from '../../src/lib/errors';
import { cloudProvider } from '../../src/cloud';
import { createBackupStore } from '../../src/cloud/backup-store';
import { resolveCloudConfig } from '../../src/cloud/config';
import { secureSessionStore } from '../../src/auth/session';
import { backupObjectPath } from '../../src/lib/backup-schedule';
import { SectionHeader } from '../../src/components/layout';
import { useRouter } from 'expo-router';

export default function BackupScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const init = useStore((s) => s.init);
  const resetWriteQueue = useStore((s) => s.resetWriteQueue);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const router = useRouter();
  const configured = cloudProvider().id !== 'none';
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let alive = true;
    secureSessionStore.load().then((session) => {
      if (alive) setSignedIn(Boolean(session?.accessToken));
    });
    return () => {
      alive = false;
    };
  }, []);

  const cloudStore = async () => {
    const config = resolveCloudConfig(process.env);
    const session = await secureSessionStore.load();
    if (!config || !session?.accessToken) return null;
    return { store: createBackupStore(config, session.accessToken), userId: session.userId };
  };

  const uploadToCloud = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const cloud = await cloudStore();
      if (!cloud) {
        setStatus(t('backup.needAccount'));
        return;
      }
      const data = await exportBackup(settings as unknown as Record<string, unknown>);
      await cloud.store.upload(backupObjectPath(cloud.userId, new Date()), JSON.stringify(data));
      await updateSettings({ backupLastAt: new Date().toISOString(), backupLastError: null });
      setStatus(t('backup.uploaded', { n: totalRows(data.counts) }));
    } catch {
      setStatus(t('backup.uploadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const restoreFromCloud = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const cloud = await cloudStore();
      if (!cloud) {
        setStatus(t('backup.needAccount'));
        return;
      }
      const text = await cloud.store.download(backupObjectPath(cloud.userId, new Date()));
      setBusy(false);
      if (!text) {
        setStatus(t('backup.cloudEmpty'));
        return;
      }
      const { file, summary } = await readBackup(text);
      const current = totalRows(await countRows());
      Alert.alert(
        t('backup.confirmTitle'),
        t('backup.confirmBody', { current, incoming: summary.totalRows, date: summary.createdAt.slice(0, 10) }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('backup.confirmAction'),
            style: 'destructive',
            onPress: () => {
              void (async () => {
                let safetyPath: string | null = null;
                try {
                  const safety = await exportBackup(settings as unknown as Record<string, unknown>);
                  safetyPath = await writeFile(
                    JSON.stringify(safety),
                    `ward-before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
                  );
                } catch {
                  safetyPath = null;
                }
                await applyRestore(file, safetyPath);
              })();
            },
          },
        ],
      );
    } catch (e) {
      setBusy(false);
      setStatus(failMessage(e));
    }
  };
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const failMessage = (e: unknown): string => t(errorKeyFor(e));

  const writeFile = async (json: string, name: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      return null;
    }
    const path = `${FileSystem.documentDirectory}${name}`;
    await FileSystem.writeAsStringAsync(path, json, { encoding: FileSystem.EncodingType.UTF8 });
    return path;
  };

  const doExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const data = await exportBackup(useStore.getState().settings as unknown as Record<string, unknown>);
      const name = `ward-backup-${data.createdAt.slice(0, 10)}.json`;
      const path = await writeFile(JSON.stringify(data), name);
      if (path && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: name });
      }
      setStatus(t('backup.exportedCount', { n: totalRows(data.counts) }));
    } catch {
      setStatus(t('backup.exportFail'));
    } finally {
      setBusy(false);
    }
  };

  const applyRestore = async (file: BackupFile, safetyPath: string | null) => {
    setBusy(true);
    setStatus(null);
    try {
      const restored = await restoreBackup(file);
      resetWriteQueue();
      await init();
      const message = t('backup.restoredCount', { n: totalRows(restored) });
      setStatus(safetyPath ? `${message} ${t('backup.safetyKept', { path: safetyPath })}` : message);
    } catch (e) {
      setStatus(failMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) {
        setBusy(false);
        return;
      }
      const asset = picked.assets[0] as { uri: string; file?: File };
      const text =
        Platform.OS === 'web'
          ? asset.file
            ? await asset.file.text()
            : await (await fetch(asset.uri)).text()
          : await FileSystem.readAsStringAsync(asset.uri);

      const { file, summary } = await readBackup(text);
      const current = totalRows(await countRows());
      const missing = incompleteTables(file);
      setBusy(false);

      // Nothing is written before the user sees exactly what changes.
      const lines = [
        t('backup.confirmBody', { current, incoming: summary.totalRows, date: summary.createdAt.slice(0, 10) }),
        missing.length ? t('backup.confirmMissing', { n: missing.length }) : '',
      ].filter(Boolean);
      Alert.alert(t('backup.confirmTitle'), lines.join('\n\n'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('backup.confirmAction'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              // A copy of what is on the device now, so the restore can be undone.
              let safetyPath: string | null = null;
              try {
                const safety = await exportBackup(useStore.getState().settings as unknown as Record<string, unknown>);
                safetyPath = await writeFile(
                  JSON.stringify(safety),
                  `ward-before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
                );
              } catch {
                safetyPath = null;
              }
              await applyRestore(file, safetyPath);
            })();
          },
        },
      ]);
    } catch (e) {
      setBusy(false);
      setStatus(failMessage(e));
    }
  };

  return (
    <Screen>
      <PageHeader title={t('backup.title')} />
      <View style={{ paddingHorizontal: space(4), gap: space(3) }}>
        <T variant="small" color={colors.textMuted}>
          {t('backup.note')}
        </T>
        <Card style={{ gap: space(3) }}>
          <View style={{ gap: space(3) }}>
            <Button label={t('backup.export')} onPress={doExport} disabled={busy} />
            <Button label={t('backup.restore')} onPress={doRestore} variant="secondary" disabled={busy} />
          </View>
          {status ? (
            <T variant="small" color={colors.primary}>
              {status}
            </T>
          ) : null}
        </Card>
        <View>
          <SectionHeader title={t('backup.cloudTitle')} />
          <Card style={{ gap: space(3) }}>
            <T variant="small" color={colors.textMuted}>
              {!configured ? t('account.notConfiguredBody') : signedIn ? t('backup.cloudOn') : t('backup.needAccount')}
            </T>
            {configured && signedIn ? (
              <>
                <View style={{ gap: space(2) }}>
                  <Button
                    label={t('backup.freqOff')}
                    variant={settings.backupFrequency === 'off' ? 'primary' : 'secondary'}
                    onPress={() => updateSettings({ backupFrequency: 'off' })}
                    disabled={busy}
                  />
                  <Button
                    label={t('backup.freqDaily')}
                    variant={settings.backupFrequency === 'daily' ? 'primary' : 'secondary'}
                    onPress={() => updateSettings({ backupFrequency: 'daily' })}
                    disabled={busy}
                  />
                  <Button
                    label={t('backup.freqWeekly')}
                    variant={settings.backupFrequency === 'weekly' ? 'primary' : 'secondary'}
                    onPress={() => updateSettings({ backupFrequency: 'weekly' })}
                    disabled={busy}
                  />
                </View>
                <T variant="tiny" color={colors.textFaint}>
                  {settings.backupLastAt ? t('backup.lastAt', { at: settings.backupLastAt.slice(0, 16).replace('T', ' ') }) : t('backup.never')}
                </T>
                {settings.backupLastError ? (
                  <T variant="tiny" color={colors.warning}>
                    {t('backup.lastError')}
                  </T>
                ) : null}
                <Button label={t('backup.uploadNow')} onPress={uploadToCloud} disabled={busy} />
                <Button label={t('backup.restoreCloud')} variant="secondary" onPress={restoreFromCloud} disabled={busy} />
              </>
            ) : (
              <Button label={t('account.title')} variant="secondary" onPress={() => router.push('/settings/account')} />
            )}
          </Card>
        </View>

        <T variant="tiny" color={colors.textFaint}>
          {t('profile.dataNote')}
        </T>
      </View>
    </Screen>
  );
}
