import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Meter } from '../../src/components/Bars';
import { Card, PageHeader, Screen } from '../../src/components/layout';
import { radius, space } from '../../src/theme';
import { num } from '../../src/lib/format';
import { LIBRARY_ITEMS, type LibraryItem } from '../../src/data/library';
import {
  getHadithDownloadState,
  installHadithEdition,
  installedHadithEditions,
  loadHadithEdition,
  subscribeHadithDownload,
  type HadithEdition,
} from '../../src/lib/hadith-data';
import { chaptersOf, clampPosition, readingPercent } from '../../src/lib/hadith-progress';
import { useStore } from '../../src/store';

/**
 * The books screen: every hadith book in one place, whether it is installed,
 * how far he has actually read it, and where he stopped. The list used to live
 * inside the hadith page; it has its own screen now and opens straight into the
 * reader.
 */
export default function BooksScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const download = useSyncExternalStore(subscribeHadithDownload, getHadithDownloadState);
  const reading = useStore((s) => s.settings.hadithReading);
  const [installed, setInstalled] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<Record<string, HadithEdition | null>>({});
  const [busy, setBusy] = useState<string | null>(null);

  // The catalog is fixed, so it is read once. Rebuilding it every render gave the
  // sort a new input each time, which re-ran the refresh effect in a loop.
  const allBooks = useMemo<LibraryItem[]>(
    () => LIBRARY_ITEMS.filter((item) => item.install.type === 'hadith'),
    [],
  );
  // What he has downloaded comes first, in the order it was installed; the rest
  // stays in the catalog order, so a shelf he already owns is one tap away.
  const books = useMemo(() => {
    const rank = (item: LibraryItem) => {
      const edition = item.install.type === 'hadith' ? item.install.edition : '';
      const at = installed.indexOf(edition);
      return at === -1 ? Number.MAX_SAFE_INTEGER : at;
    };
    return [...allBooks].sort((a, b) => rank(a) - rank(b));
  }, [allBooks, installed]);

  const refresh = useCallback(async () => {
    const editions = await installedHadithEditions();
    // Same list, same array: setting a fresh one every time is what kept the
    // effect below firing.
    setInstalled((prev) =>
      prev.length === editions.length && prev.every((edition, at) => edition === editions[at]) ? prev : editions,
    );
    const next: Record<string, HadithEdition | null> = {};
    for (const item of allBooks) {
      if (item.install.type !== 'hadith') continue;
      if (!editions.includes(item.install.edition)) continue;
      next[item.id] = await loadHadithEdition(item.install.edition);
    }
    setLoaded(next);
  }, [allBooks]);

  useEffect(() => {
    // The installed list and the books themselves are read asynchronously, so
    // the state lands after the effect returns, not during it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh, download?.running]);

  const start = async (item: LibraryItem) => {
    if (item.install.type !== 'hadith') return;
    setBusy(item.id);
    try {
      await installHadithEdition(item.install.edition);
      await refresh();
    } catch {
      // The library screen owns the failure text; here the row simply stays
      // downloadable so he can try again.
    } finally {
      setBusy(null);
    }
  };

  // One row per book, in a list that scrolls: a long shelf used to run past the
  // bottom of the screen with nothing to scroll it.
  const renderBook = (item: LibraryItem) => {
    const edition = item.install.type === 'hadith' ? item.install.edition : '';
    const isInstalled = installed.includes(edition);
    const book = loaded[item.id] ?? null;
    const position = reading[item.id];
    const percent = readingPercent(book, position);
    const chapters = book ? chaptersOf(book) : [];
    const at = clampPosition(position, chapters);
    const chapterName = chapters[at.section]?.name ?? '';
    const running = download?.running && download.edition === edition;
    return (
      <Card>
        <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1 }}>
            <T variant="body" weight="semibold">{item.title}</T>
            <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{item.subtitle}</T>
          </View>
          {isInstalled ? (
            <Pressable
              onPress={() => router.push(`/hadith/book/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${t('books.open')} ${item.title}`}
              style={[styles.action, { backgroundColor: colors.primary }]}
            >
              <Icon name="book" size={18} color={colors.onPrimary} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => start(item)}
              disabled={busy === item.id || Boolean(running)}
              accessibilityRole="button"
              accessibilityLabel={`${t('books.download')} ${item.title}`}
              style={[styles.action, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth, opacity: busy === item.id || running ? 0.5 : 1 }]}
            >
              <Icon name="download" size={18} color={colors.primary} />
            </Pressable>
          )}
        </View>

        {running ? (
          <View style={{ marginTop: space(3) }}>
            <Meter percent={Math.round(((download?.received ?? 0) / Math.max(1, download?.total ?? 1)) * 100)} color={colors.primary} />
            <T variant="tiny" color={colors.textMuted} style={{ marginTop: space(2) }}>{t('books.downloading')}</T>
          </View>
        ) : isInstalled ? (
          <View style={{ marginTop: space(3) }}>
            <Meter percent={percent} color={colors.primary} />
            <View style={[styles.foot, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="tiny" color={colors.textMuted}>{`${t('books.progress')} ${num(percent, lang)}%`}</T>
              <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ flex: 1, textAlign: rtl ? 'left' : 'right' }}>
                {chapterName ? `${t('books.lastAt')}: ${chapterName} · ${num(at.index + 1, lang)}` : ''}
              </T>
            </View>
          </View>
        ) : (
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(3) }}>{t('books.notInstalled')}</T>
        )}
      </Card>
    );
  };

  return (
    <Screen scroll={false}>
      <FlatList
        data={books}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={<PageHeader title={t('books.title')} subtitle={t('books.subtitle')} />}
        contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(24), gap: space(3) }}
        showsVerticalScrollIndicator
        renderItem={({ item }) => renderBook(item)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space(3) },
  action: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  foot: { alignItems: 'center', gap: space(2), marginTop: space(2) },
});
