import React, { useState } from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { radius, space } from '../../src/theme';
import { exportBackup, parseBackup, restoreBackup } from '../../src/db/backup';

export default function BackupScreen() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const init = useStore((s) => s.init);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const doExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const data = await exportBackup(useStore.getState().settings as unknown as Record<string, unknown>);
      const json = JSON.stringify(data);
      const name = `ward-backup-${data.createdAt.slice(0, 10)}.json`;
      if (Platform.OS === 'web') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const path = `${FileSystem.cacheDirectory}${name}`;
        await FileSystem.writeAsStringAsync(path, json, { encoding: FileSystem.EncodingType.UTF8 });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: name });
        }
      }
      setStatus(t('backup.exported'));
    } catch {
      setStatus(t('backup.failed'));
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
      const data = parseBackup(text);
      await restoreBackup(data);
      await init();
      setStatus(t('backup.restored'));
    } catch (e) {
      console.error('restore failed', e);
      setStatus(`${t('backup.failed')} ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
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
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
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
