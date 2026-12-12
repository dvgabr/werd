import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { space } from '../../src/theme';
import { countRows, totalRows } from '../../src/db/backup';
import { pendingCount, pruneSent } from '../../src/db/sync-ops';

/**
 * Storage (Stage 6 §13). It shows what the app actually takes on the device and
 * what can be cleaned without touching the user's records: the database file, the
 * records inside it, and the sync outbox.
 */
export default function StorageScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [dbBytes, setDbBytes] = useState<number | null>(null);
  const [rows, setRows] = useState(0);
  const [pending, setPending] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const path = `${FileSystem.documentDirectory}SQLite/ward.db`;
      const info = await FileSystem.getInfoAsync(path);
      setDbBytes(info.exists && 'size' in info ? Number(info.size ?? 0) : null);
    } catch {
      setDbBytes(null);
    }
    setRows(totalRows(await countRows()));
    setPending(await pendingCount());
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const cleanQueue = async () => {
    const removed = await pruneSent();
    await load();
    setMessage(t('storage.cleaned', { n: removed }));
  };

  const sizeLabel = dbBytes === null ? t('storage.unknown') : `${(dbBytes / (1024 * 1024)).toFixed(1)} ${t('storage.mb')}`;

  return (
    <Screen>
      <PageHeader title={t('storage.title')} subtitle={t('storage.note')} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card style={{ gap: space(2) }}>
          <T variant="body" weight="semibold">
            {t('storage.db')}
          </T>
          <T variant="small" color={colors.textMuted}>
            {sizeLabel}
          </T>
          <T variant="small" color={colors.textMuted}>
            {t('storage.rows', { n: rows })}
          </T>
        </Card>

        <View>
          <SectionHeader title={t('storage.cleanup')} />
          <Card style={{ gap: space(2) }}>
            <T variant="small" color={colors.textMuted}>
              {t('storage.queueLine', { n: pending })}
            </T>
            <Button label={t('storage.cleanQueue')} variant="secondary" onPress={cleanQueue} />
            <Button label={t('privacy.deleteLocal')} variant="secondary" onPress={() => router.push('/(tabs)/profile')} />
          </Card>
        </View>

        {message ? (
          <T variant="small" color={colors.primary}>
            {message}
          </T>
        ) : null}

        <T variant="tiny" color={colors.textFaint}>
          {t('storage.note2')}
        </T>
      </View>
    </Screen>
  );
}
