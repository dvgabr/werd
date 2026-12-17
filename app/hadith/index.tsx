import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Sheet } from '../../src/components/Sheet';
import { radius, space } from '../../src/theme';
import { hadithProvider } from '../../src/content/hadith';
import { useNawawi } from '../../src/content/use-nawawi';
import { ensureNawawiLoaded } from '../../src/content/nawawi';
import { recordsBetween } from '../../src/db/repositories';
import { latinDigits } from '../../src/lib/format';
import { addDaysKey } from '../../src/lib/habits';
import { installedHadithEditions } from '../../src/lib/hadith-data';
import { libraryItem } from '../../src/data/library';
import type { HadithItem } from '../../src/data/content';

const LOG_DAYS = 14;

export default function HadithScreen() {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const activities = useStore((s) => s.activities);
  const records = useStore((s) => s.records);
  const bookmarks = useStore((s) => s.bookmarks);
  const hadithReads = useStore((s) => s.hadithReads);
  const settings = useStore((s) => s.settings);
  const today = useStore((s) => s.date);
  const markHadithRead = useStore((s) => s.markHadithRead);
  const router = useRouter();
  const updateSettings = useStore((s) => s.updateSettings);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const setBookmarkNotes = useStore((s) => s.setBookmarkNotes);

  // The Forty Hadith are downloaded, so the list fills in when the text arrives.
  const nawawi = useNawawi();
  const hadith = nawawi.items;

  const activity = activities.find((a) => a.key === 'hadith');
  const done = activity ? Boolean(records[activity.id]?.completed) : false;

  const [filter, setFilter] = useState<'all' | 'fav'>('all');
  // Books downloaded from the library, listed here so they are readable.
  const [installedBooks, setInstalledBooks] = useState<{ id: string; title: string }[]>([]);

  // The library writes to the device, so the list is read when the screen opens.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const ids = await installedHadithEditions();
      if (!alive) return;
      setInstalledBooks(ids.map((id) => ({ id, title: libraryItem(id)?.title ?? id })));
    })();
    return () => {
      alive = false;
    };
  }, []);
  const [collection, setCollection] = useState<string>('all');
  const [noteFor, setNoteFor] = useState<HadithItem | null>(null);
  const [noteText, setNoteText] = useState('');
  const [log, setLog] = useState<{ date: string; done: boolean }[]>([]);

  const bookmarkOf = (id: string) => bookmarks.find((b) => b.contentType === 'hadith' && b.reference === id) ?? null;

  useEffect(() => {
    if (!activity) return;
    let alive = true;
    (async () => {
      const from = addDaysKey(today, -(LOG_DAYS - 1));
      const rows = await recordsBetween(from, today);
      if (!alive) return;
      const doneByDay = new Set(rows.filter((r) => r.activityId === activity.id && r.completed).map((r) => r.date));
      const out: { date: string; done: boolean }[] = [];
      for (let i = LOG_DAYS - 1; i >= 0; i -= 1) {
        const key = addDaysKey(today, -i);
        out.push({ date: key, done: doneByDay.has(key) });
      }
      setLog(out);
    })();
    return () => {
      alive = false;
    };
  }, [activity, records, today]);

  const list = useMemo(
    () =>
      (filter === 'fav'
        ? hadith.filter((h) => bookmarks.some((b) => b.contentType === 'hadith' && b.reference === h.id))
        : hadith
      ).filter(
        (h) => collection === 'all' || hadithProvider.byCollection(collection).some((x) => x.id === h.id),
      ),
    [filter, bookmarks, collection, hadith],
  );

  const readDays = log.filter((d) => d.done).length;
  const weekFrom = addDaysKey(today, -6);
  const monthFrom = addDaysKey(today, -29);
  const readToday = hadithReads.filter((r) => r.readAt.slice(0, 10) === today).length;
  const readWeek = hadithReads.filter((r) => r.readAt.slice(0, 10) >= weekFrom).length;
  const readMonth = hadithReads.filter((r) => r.readAt.slice(0, 10) >= monthFrom).length;
  const dailyTarget = settings.hadithDailyTarget ?? 1;
  // A saved id from the old selection may no longer exist after the content
  // changed; fall back to starting from the first hadith instead of a dead link.
  const lastHadith = settings.hadithLastId ? hadithProvider.byId(settings.hadithLastId) : null;

  const openNote = (h: HadithItem) => {
    setNoteFor(h);
    setNoteText(bookmarkOf(h.id)?.notes ?? '');
  };

  const saveNote = async () => {
    if (!noteFor) return;
    const bm = bookmarkOf(noteFor.id);
    if (!bm) {
      // a note always belongs to a favourite: bookmark first, then attach the note
      await toggleBookmark('hadith', noteFor.id);
      const created = useStore.getState().bookmarks.find((b) => b.contentType === 'hadith' && b.reference === noteFor.id);
      if (created && noteText.trim()) await setBookmarkNotes(created.id, noteText);
    } else if (noteText.trim()) {
      await setBookmarkNotes(bm.id, noteText);
    }
    setNoteFor(null);
  };

  return (
    <Screen>
      <PageHeader title={t('hadith.title')} subtitle={t('hadith.subtitle')} />
      <View style={{ paddingHorizontal: space(4), gap: space(5) }}>
        {installedBooks.length > 0 ? (
          <Card>
            <SectionHeader title={t('hadith.installedBooks')} action={t('hadith.library')} onAction={() => router.push('/library')} />
            <View style={{ gap: space(2) }}>
              {installedBooks.map((book) => (
                <Pressable
                  key={book.id}
                  onPress={() => router.push(`/hadith/book/${book.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={book.title}
                  style={[styles.bookRow, { borderColor: colors.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}
                >
                  <View style={{ flex: 1 }}>
                    <T variant="small" weight="semibold">{book.title}</T>
                    <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>{t('hadith.readOffline')}</T>
                  </View>
                  <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}
        <Card tone={done ? 'primarySoft' : 'surface'} style={done ? { borderColor: 'transparent' } : undefined}>
          <View style={[styles.doneRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="body" weight="semibold" color={done ? colors.primary : colors.text}>
                {done ? t('hadith.doneToday') : t('hadith.todayTarget')}
              </T>
              <T variant="tiny" color={done ? colors.primary : colors.textFaint} style={{ marginTop: 2 }}>
                {t('hadith.one')}
              </T>
            </View>
            {activity ? (
              <Pressable
                onPress={() => {
                  const firstUnread = hadith.find((h) => !hadithReads.some((r) => r.hadithId === h.id)) ?? hadith[0];
                  markHadithRead(firstUnread.id).catch(() => {});
                }}
                style={[styles.markBtn, { borderColor: done ? colors.primary : colors.border, backgroundColor: done ? colors.primary : 'transparent' }]}
                accessibilityRole="button"
                accessibilityLabel={done ? t('common.done') : t('hadith.markRead')}
              >
                <Icon name={done ? 'check' : 'plus'} size={14} color={done ? colors.onPrimary : colors.primary} />
                <T variant="small" weight="medium" color={done ? colors.onPrimary : colors.primary}>
                  {done ? t('common.done') : t('hadith.markRead')}
                </T>
              </Pressable>
            ) : null}
          </View>
        </Card>

        <Card>
          <View style={{ gap: space(3) }}>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center' }}>
              <T variant="body" weight="medium" style={{ flex: 1 }}>
                {t('hadith.progress')}
              </T>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(2) }}>
                {[1, 3].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => updateSettings({ hadithDailyTarget: n }).catch(() => {})}
                    style={[styles.chip, { borderColor: dailyTarget === n ? colors.primary : colors.border, backgroundColor: dailyTarget === n ? colors.primarySoft : colors.surface }]}
                  >
                    <T variant="tiny" color={dailyTarget === n ? colors.primary : colors.text}>
                      {latinDigits(String(n))}
                    </T>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => updateSettings({ hadithDailyTarget: dailyTarget + 1 }).catch(() => {})}
                  style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surface }]}
                >
                  <T variant="tiny" color={colors.text}>{`${latinDigits(String(dailyTarget))} +`}</T>
                </Pressable>
              </View>
            </View>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(3) }}>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.readToday')}: ${latinDigits(String(readToday))} / ${latinDigits(String(dailyTarget))}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.readWeek')}: ${latinDigits(String(readWeek))}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.readMonth')}: ${latinDigits(String(readMonth))}`}</T>
              <T variant="tiny" color={colors.textMuted}>{`${t('hadith.totalRead')}: ${latinDigits(String(hadithReads.length))} / ${latinDigits(String(hadith.length))}`}</T>
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('hadith.log')} />
          <Card style={{ gap: space(3) }}>
            <View style={[styles.logHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <T variant="tiny" color={colors.textFaint} style={{ flex: 1 }}>
                {t('hadith.logDays')}
              </T>
              <T variant="tiny" weight="medium" color={colors.primary}>
                {`${readDays} ${t('common.of')} ${LOG_DAYS}`}
              </T>
            </View>
            <View style={[styles.logGrid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {log.map((d) => (
                <View
                  key={d.date}
                  style={[
                    styles.logCell,
                    { backgroundColor: d.done ? colors.primary : colors.surfaceAlt, borderColor: d.done ? colors.primary : colors.border },
                  ]}
                  accessibilityLabel={`${d.date} ${d.done ? t('hadith.logDay') : ''}`}
                >
                  <T variant="tiny" color={d.done ? colors.onPrimary : colors.textFaint}>
                    {latinDigits(String(Number(d.date.slice(8, 10))))}
                  </T>
                </View>
              ))}
            </View>
            {readDays === 0 ? (
              <T variant="tiny" color={colors.textFaint}>
                {t('hadith.logEmpty')}
              </T>
            ) : null}
          </Card>
        </View>

        {nawawi.status === 'ready' ? null : (
          <Card>
            <View style={{ gap: space(2) }}>
              <T variant="body" weight="medium">
                {nawawi.status === 'loading' ? t('hadith.loadingText') : t('hadith.needsConnection')}
              </T>
              {nawawi.status === 'missing' ? (
                <Pressable onPress={() => void ensureNawawiLoaded()} hitSlop={8} accessibilityRole="button">
                  <T variant="small" weight="semibold" color={colors.primary}>
                    {t('works.retry')}
                  </T>
                </Pressable>
              ) : null}
            </View>
          </Card>
        )}

        <Card>
          <Pressable
            onPress={() => router.push(`/hadith/${lastHadith?.id ?? hadith[0]?.id ?? ''}`)}
            style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
          >
            <View style={{ width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
              <Icon name="book" size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="body" weight="medium">
                {lastHadith ? t('hadith.resume') : t('hadith.startFirst')}
              </T>
              {lastHadith ? (
                <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }}>
                  {lastHadith.source}
                </T>
              ) : null}
            </View>
            <Icon name="chevron" size={15} color={colors.textFaint} flip={rtl} />
          </Pressable>
        </Card>

        <View>
          <SectionHeader title={t('hadith.collection')} />
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: space(2), marginBottom: space(3) }}>
            {[{ id: 'all', nameAr: t('common.all'), count: hadith.length }, ...hadithProvider.collections].map((c) => {
              const active = collection === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCollection(c.id)}
                  style={[styles.chip, { borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primarySoft : colors.surface }]}
                >
                  <T variant="tiny" color={active ? colors.primary : colors.text}>
                    {`${c.nameAr} · ${latinDigits(String(c.count))}`}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <T variant="tiny" color={colors.textFaint} style={{ marginBottom: space(3) }}>
            {t('hadith.booksUnavailable')}
          </T>
          <View style={[styles.filters, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            {(['all', 'fav'] as const).map((key) => {
              const active = filter === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setFilter(key)}
                  style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'all' ? t('common.all') : t('hadith.fav')}
                >
                  <T variant="tiny" weight={active ? 'semibold' : 'medium'} color={active ? colors.onPrimary : colors.textMuted}>
                    {key === 'all' ? t('common.all') : `${t('hadith.fav')}${bookmarks.length ? ` (${bookmarks.length})` : ''}`}
                  </T>
                </Pressable>
              );
            })}
          </View>

          <View style={{ gap: space(3), marginTop: space(3) }}>
            {list.length === 0 ? (
              <Card>
                <T variant="small" color={colors.textFaint}>
                  {t('hadith.favEmpty')}
                </T>
              </Card>
            ) : null}
            {list.map((h) => {
              const bm = bookmarkOf(h.id);
              const starred = Boolean(bm);
              return (
                <Pressable key={h.id} onPress={() => router.push(`/hadith/${h.id}`)}>
                <Card>
                  <View style={[styles.sourceRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <View style={[styles.sourceChip, { backgroundColor: colors.surfaceAlt }]}>
                      <T variant="tiny" color={colors.textMuted}>
                        {latinDigits(h.source)}
                      </T>
                    </View>
                    <View style={{ flex: 1 }} />
                    <Pressable
                      onPress={() => openNote(h)}
                      hitSlop={8}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('hadith.note')}
                    >
                      <Icon name="edit" size={15} color={bm?.notes ? colors.primary : colors.textFaint} />
                    </Pressable>
                    <Pressable
                      onPress={() => toggleBookmark('hadith', h.id)}
                      hitSlop={8}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('hadith.fav')}
                    >
                      <Icon name="star" size={17} color={starred ? colors.primary : colors.textFaint} />
                    </Pressable>
                  </View>
                  <T variant="body" style={{ marginTop: space(2), lineHeight: 30 }} numberOfLines={4}>
                    {h.text}
                  </T>
                  <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(1), marginTop: space(2) }}>
                    <T variant="tiny" color={colors.primary}>
                      {t('hadith.open')}
                    </T>
                    <Icon name="chevron" size={13} color={colors.primary} flip={rtl} />
                  </View>
                  {bm?.notes ? (
                    <View style={[styles.noteBox, { backgroundColor: colors.primarySoft, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                      <Icon name="edit" size={13} color={colors.primary} />
                      <T variant="tiny" color={colors.primary} style={{ flex: 1 }}>
                        {bm.notes}
                      </T>
                    </View>
                  ) : null}
                </Card>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <Sheet open={noteFor !== null} onClose={() => setNoteFor(null)} title={noteFor ? latinDigits(noteFor.source) : ''}>
        <TextInput
          value={noteText}
          onChangeText={setNoteText}
          placeholder={t('hadith.notePlaceholder')}
          placeholderTextColor={colors.textFaint}
          multiline
          style={[
            styles.input,
            { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left', backgroundColor: colors.surface },
          ]}
        />
        <Pressable onPress={saveNote} style={[styles.saveBtn, { backgroundColor: colors.primary }]} accessibilityRole="button">
          <T variant="body" weight="semibold" color={colors.onPrimary}>
            {t('hadith.noteSave')}
          </T>
        </Pressable>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bookRow: { alignItems: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  doneRow: { alignItems: 'center', gap: space(3) },
  markBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  sourceRow: { alignItems: 'center', gap: space(2) },
  sourceChip: { paddingHorizontal: space(2.5), paddingVertical: 4, borderRadius: radius.sm },
  iconBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  noteBox: { marginTop: space(3), padding: space(3), borderRadius: radius.sm, alignItems: 'flex-start', gap: space(2) },
  filters: { gap: space(2), alignItems: 'center' },
  chip: { paddingHorizontal: space(3.5), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  logHead: { alignItems: 'center' },
  logGrid: { flexWrap: 'wrap', gap: 8 },
  logCell: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  input: { minHeight: 110, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space(3), textAlignVertical: 'top' },
  saveBtn: { marginTop: space(3), height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
