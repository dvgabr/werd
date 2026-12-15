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
import { LIBRARY_ITEMS } from '../../src/data/library';
import { installedHadithBytes, installedHadithEditions } from '../../src/lib/hadith-data';
import { tafsirCachedSurahCount } from '../../src/lib/tafsir-data';

/**
 * Storage (Stage 6 §13). It shows what the app actually takes on the device and
 * what can be cleaned without touching the user's records: the database file, the
 * records inside it, and the sync outbox.
 */
export default function StorageScreen() {
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  // Plain strings rather than shared-dictionary keys: the offline list is one
  // small card, and keeping it out of the dictionary keeps the patch from
  // colliding with every other patch that edits that block.
  const L =
    lang === 'ar'
      ? {
          title: 'المحتوى المنزّل',
          bundled: 'التفسير الميسر',
          offline: 'مربوط في التطبيق',
          empty: 'لسه مفيش تفسير أو كتاب حديث منزّل. نزّلهم من المكتبة عشان يشتغلوا من غير إنترنت.',
          surahs: (n: number) => `${n} سورة`,
        }
      : {
          title: 'Downloaded content',
          bundled: 'Tafsir al-Muyassar',
          offline: 'Bundled in the app',
          empty: 'No tafsir or hadith book downloaded yet. Install them from the library so they work without a network.',
          surahs: (n: number) => `${n} surahs`,
        };
  const router = useRouter();
  const [dbBytes, setDbBytes] = useState<number | null>(null);
  const [rows, setRows] = useState(0);
  const [pending, setPending] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  /** What is already on the device, so he knows what works with no network. */
  const [content, setContent] = useState<{ label: string; detail: string }[]>([]);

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
    // Content that works with no network: the bundled tafsir, the tafsirs he
    // downloaded, and the hadith books he installed.
    const rowsOut: { label: string; detail: string }[] = [];
    for (const item of LIBRARY_ITEMS) {
      if (item.install.type !== 'tafsir') continue;
      // The bundled tafsir already has its own line: it is offline by default.
      if (item.install.sourceId === 'muyassar') continue;
      const count = await tafsirCachedSurahCount(item.install.sourceId).catch(() => 0);
      if (count > 0) rowsOut.push({ label: item.title, detail: `${count}` });
    }
    for (const edition of await installedHadithEditions().catch(() => [] as string[])) {
      const item = LIBRARY_ITEMS.find((row) => row.install.type === 'hadith' && row.install.edition === edition);
      const bytes = await installedHadithBytes(edition).catch(() => 0);
      rowsOut.push({
        label: item?.title ?? edition,
        detail: `${(bytes / (1024 * 1024)).toFixed(1)} ${t('storage.mb')}`,
      });
    }
    setContent(rowsOut);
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
          <SectionHeader title={L.title} />
          <Card style={{ gap: space(2) }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
              <T variant="small">{L.bundled}</T>
              <T variant="tiny" color={colors.textMuted}>{L.offline}</T>
            </View>
            {content.length === 0 ? (
              <T variant="tiny" color={colors.textFaint}>
                {L.empty}
              </T>
            ) : (
              content.map((row) => (
                <View key={row.label} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                  <T variant="small" style={{ flex: 1 }}>{row.label}</T>
                  <T variant="tiny" color={colors.textMuted}>{row.detail}</T>
                </View>
              ))
            )}
          </Card>
        </View>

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
