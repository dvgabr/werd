import React, { useState } from 'react';
import { Alert, Platform, View, StyleSheet } from 'react-native';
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

export default function BackupScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const init = useStore((s) => s.init);
  const resetWriteQueue = useStore((s) => s.resetWriteQueue);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const failMessage = (e: unknown): string => {
    if (e instanceof BackupError) {
      switch (e.code) {
        case 'INVALID_JSON':
        case 'NOT_A_BACKUP':
        case 'UNKNOWN_TABLE':
        case 'UNKNOWN_COLUMN':
          return t('backup.errNotOurs');
        case 'UNSUPPORTED_VERSION':
          return t('backup.errVersion');
        case 'NEWER_SCHEMA':
          return t('backup.errNewer');
        case 'COUNT_MISMATCH':
        case 'CHECKSUM_MISMATCH':
        case 'BAD_ROW':
          return t('backup.errCorrupt');
      }
    }
    return t('backup.failed');
  };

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
        <T variant="tiny" color={colors.textFaint}>
          {t('profile.dataNote')}
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({});
