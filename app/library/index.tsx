import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Meter } from '../../src/components/Bars';
import { Segmented } from '../../src/components/controls';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { num } from '../../src/lib/format';
import { LIBRARY_KINDS, libraryItemsOfKind, type LibraryItem, type LibraryKind } from '../../src/data/library';
import {
  TAFSIR_SURAH_COUNT,
  cancelTafsirDownload,
  clearTafsirSourceCache,
  downloadTafsirSource,
  getTafsirDownloadState,
  subscribeTafsirDownload,
  tafsirCachedSurahCount,
} from '../../src/lib/tafsir-data';
import {
  cancelHadithDownload,
  getHadithDownloadState,
  hadithStorageIsPersistent,
  installHadithEdition,
  installedHadithBytes,
  installedHadithEditions,
  removeHadithEdition,
  subscribeHadithDownload,
} from '../../src/lib/hadith-data';

function megabytes(bytes: number): string {
  if (bytes <= 0) return '0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

export default function LibraryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const [kind, setKind] = useState<LibraryKind>('tafsir');
  const [installed, setInstalled] = useState<Record<string, { count: number; bytes: number }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failure, setFailure] = useState<Record<string, string>>({});
  const tafsirDownload = useSyncExternalStore(subscribeTafsirDownload, getTafsirDownloadState);
  const hadithDownload = useSyncExternalStore(subscribeHadithDownload, getHadithDownloadState);

  const refresh = useCallback(async () => {
    const next: Record<string, { count: number; bytes: number }> = {};
    for (const edition of await installedHadithEditions()) {
      // The installed edition is named by the item's own id; renaming it here
      // is what made a finished download look un-installed again.
      next[edition] = { count: 1, bytes: await installedHadithBytes(edition) };
    }
    for (const item of libraryItemsOfKind('tafsir')) {
      if (item.install.type !== 'tafsir') continue;
      next[item.id] = { count: await tafsirCachedSurahCount(item.install.sourceId), bytes: 0 };
    }
    setInstalled(next);
  }, []);

  // The installed list is read asynchronously, so the state lands after the
  // effect returns rather than during it.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const next: Record<string, { count: number; bytes: number }> = {};
      for (const edition of await installedHadithEditions()) {
        // The installed edition is named by the item's own id; renaming it here
      // is what made a finished download look un-installed again.
      next[edition] = { count: 1, bytes: await installedHadithBytes(edition) };
      }
      for (const item of libraryItemsOfKind('tafsir')) {
        if (item.install.type !== 'tafsir') continue;
        next[item.id] = { count: await tafsirCachedSurahCount(item.install.sourceId), bytes: 0 };
      }
      if (alive) setInstalled(next);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [tafsirDownload?.done, tafsirDownload?.running, hadithDownload?.running, refresh]);

  const isInstalled = (item: LibraryItem): boolean => {
    if (item.install.type === 'hadith') return Boolean(installed[item.id]?.count);
    const state = installed[item.id];
    return Boolean(state && state.count >= TAFSIR_SURAH_COUNT);
  };

  const isPartial = (item: LibraryItem): boolean => {
    if (item.install.type !== 'tafsir') return false;
    const state = installed[item.id];
    return Boolean(state && state.count > 0 && state.count < TAFSIR_SURAH_COUNT);
  };

  const progressOf = (item: LibraryItem): { done: number; total: number } | null => {
    if (item.install.type === 'tafsir' && tafsirDownload?.running && tafsirDownload.sourceId === item.install.sourceId) {
      return { done: tafsirDownload.done, total: tafsirDownload.total };
    }
    if (item.install.type === 'hadith' && hadithDownload?.running && hadithDownload.edition === item.install.edition) {
      return { done: hadithDownload.received, total: hadithDownload.total || 1 };
    }
    return null;
  };

  const start = async (item: LibraryItem) => {
    setBusyId(item.id);
    setFailure((prev) => ({ ...prev, [item.id]: '' }));
    try {
      if (item.install.type === 'tafsir') await downloadTafsirSource(item.install.sourceId);
      else await installHadithEdition(item.install.edition);
    } catch (error) {
      // A failed download must be visible, not silent.
      const message = error instanceof Error ? error.message : 'failed';
      setFailure((prev) => ({ ...prev, [item.id]: message }));
    } finally {
      setBusyId(null);
      await refresh();
    }
  };

  const stop = (item: LibraryItem) => {
    if (item.install.type === 'tafsir') cancelTafsirDownload();
    else cancelHadithDownload();
  };

  const remove = async (item: LibraryItem) => {
    setBusyId(item.id);
    try {
      if (item.install.type === 'tafsir') await clearTafsirSourceCache(item.install.sourceId);
      else await removeHadithEdition(item.install.edition);
    } finally {
      setBusyId(null);
      await refresh();
    }
  };

  const items = libraryItemsOfKind(kind);
  const totalBytes = Object.values(installed).reduce((sum, entry) => sum + entry.bytes, 0);
  const installedCount =
    libraryItemsOfKind('tafsir').filter(isInstalled).length + libraryItemsOfKind('hadith').filter(isInstalled).length;

  return (
    <Screen>
      <PageHeader title={t('library.title')} subtitle={t('library.subtitle')} />
      <Card>
        <Pressable
          onPress={() => router.push('/books')}
          accessibilityRole="button"
          accessibilityLabel={t('books.title')}
          style={[styles.booksRow, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
        >
          <Icon name="book" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <T variant="small" weight="semibold">{t('books.title')}</T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{t('books.subtitle')}</T>
          </View>
          <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
        </Pressable>
        <View style={[styles.summary, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={styles.summaryCell}>
            <T variant="tiny" color={colors.textFaint}>{t('library.installed')}</T>
            <T variant="title" weight="semibold" color={colors.primary}>{num(installedCount, lang)}</T>
          </View>
          <View style={styles.summaryCell}>
            <T variant="tiny" color={colors.textFaint}>{t('library.space')}</T>
            <T variant="title" weight="semibold" color={colors.primary} style={{ writingDirection: 'ltr' }}>
              {`${megabytes(totalBytes)} MB`}
            </T>
          </View>
        </View>
        {hadithStorageIsPersistent() ? null : (
          <T variant="tiny" color={colors.textMuted} style={{ marginTop: space(2) }}>
            {t('library.webNote')}
          </T>
        )}
        <View style={{ marginTop: space(3) }}>
          <Segmented
            options={LIBRARY_KINDS.map((entry) => ({ key: entry.kind, label: t(entry.labelKey) }))}
            value={kind}
            onChange={(next) => setKind(next as LibraryKind)}
          />
        </View>
      </Card>

      {items.length === 0 ? (
        <Card>
          <T variant="small" weight="semibold">{t('library.emptyTitle')}</T>
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('library.emptyBody')}
          </T>
        </Card>
      ) : null}

      {items.map((item) => {
        const progress = progressOf(item);
        const done = isInstalled(item);
        const partial = isPartial(item);
        const size = item.bytes ? `${megabytes(item.bytes)} MB` : `${num(TAFSIR_SURAH_COUNT, lang)} ${t('library.surahs')}`;
        return (
          <Card key={item.id}>
            <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <View style={[styles.icon, { backgroundColor: done ? colors.primary : colors.surfaceAlt }]}>
                <Icon name={done ? 'check' : 'book'} size={16} color={done ? colors.onPrimary : colors.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="body" weight="semibold">{item.title}</T>
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{item.subtitle}</T>
                <T variant="tiny" color={colors.textMuted} style={{ marginTop: 2 }}>
                  {`${size} · ${item.licence}`}
                </T>
              </View>
            </View>
            {failure[item.id] ? (
              <T variant="tiny" color={colors.error} style={{ marginTop: space(2) }}>
                {`${t('library.failed')}: ${failure[item.id]}`}
              </T>
            ) : null}
            {progress ? (
              <View style={{ marginTop: space(3) }}>
                <Meter percent={Math.round((progress.done / Math.max(1, progress.total)) * 100)} color={colors.primary} />
                <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(2) }]}>
                  <T variant="tiny" color={colors.primary} style={{ writingDirection: 'ltr' }}>
                    {`${num(progress.done, lang)} / ${num(progress.total, lang)}`}
                  </T>
                  <Pressable onPress={() => stop(item)} accessibilityRole="button" accessibilityLabel={t('library.cancel')} hitSlop={8}>
                    <T variant="tiny" weight="medium" color={colors.primary}>{t('library.cancel')}</T>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={[styles.rowBetween, { flexDirection: rtl ? 'row-reverse' : 'row', marginTop: space(3) }]}>
                {done || partial ? (
                  <T variant="tiny" color={colors.primary} style={{ flex: 1 }}>
                    {done
                      ? t('library.installedBadge')
                      : t('library.partial').replace('{count}', num(installed[item.id]?.count ?? 0, lang))}
                  </T>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <View style={[styles.actions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                  {/* Icon only: the row already says مثبّت, so the word next to
                      the icon was noise. Each icon keeps a full 44pt target and
                      a label, so it still reads as an action to a screen reader. */}
                  {done || partial ? (
                    <Pressable
                      onPress={() => remove(item)}
                      disabled={busyId === item.id}
                      accessibilityRole="button"
                      accessibilityLabel={t('library.delete')}
                      style={({ pressed }) => [styles.iconButton, { opacity: pressed || busyId === item.id ? 0.5 : 1 }]}
                    >
                      <Icon name="trash" size={20} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                  {done ? null : (
                    <Pressable
                      onPress={() => start(item)}
                      disabled={busyId === item.id}
                      accessibilityRole="button"
                      accessibilityLabel={t('library.download')}
                      style={({ pressed }) => [
                        styles.iconButton,
                        styles.downloadButton,
                        { backgroundColor: colors.primary, opacity: pressed || busyId === item.id ? 0.5 : 1 },
                      ]}
                    >
                      <Icon name="download" size={20} color={colors.onPrimary} />
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { justifyContent: 'space-between', gap: space(3) },
  booksRow: { alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, marginHorizontal: space(4), marginBottom: space(3) },
  summaryCell: { flex: 1, alignItems: 'center', gap: 2 },
  row: { alignItems: 'center', gap: space(3) },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { alignItems: 'center', gap: space(2) },
  actions: { alignItems: 'center', gap: space(2) },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  downloadButton: { width: 40, height: 40 },
});
