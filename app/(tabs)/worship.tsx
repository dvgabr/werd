import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionHeader } from '../../src/components/layout';
import { needsRevision } from '../../src/lib/memorization';
import { routineProgress, routineRunsOn } from '../../src/lib/routines';
import { fastingKind } from '../../src/lib/fasting';
import { useRouter } from 'expo-router';
import { CheckCircle, Stepper } from '../../src/components/controls';
import { Sheet } from '../../src/components/Sheet';
import { Meter } from '../../src/components/Bars';
import { adhkarChaptersProgress, adhkarSessionsByCard } from '../../src/lib/adhkar-cards';
import { hisnGroupChapters } from '../../src/data/hisn';
import { ProgressRing } from '../../src/components/ProgressRing';
import { radius, space } from '../../src/theme';
import { activityDue, buildDayItems, completedCount, dayPercent } from '../../src/lib/report';
import { latinDigits, percentLabel } from '../../src/lib/format';
import { scheduleFor } from '../../src/lib/prayer';
import { gregorianLabel, weekdayName } from '../../src/lib/hijri';
import type { Activity, Category } from '../../src/types';

const ORDER: Category[] = ['sunnah', 'adhkar', 'quran', 'hadith', 'tafsir', 'dhikr', 'habit', 'fasting', 'learning'];

const CAT_ICON: Record<string, 'mosque' | 'beads' | 'book' | 'list' | 'star' | 'moon' | 'sun'> = {
  sunnah: 'mosque',
  adhkar: 'beads',
  quran: 'book',
  hadith: 'list',
  tafsir: 'book',
  dhikr: 'beads',
  habit: 'star',
  fasting: 'moon',
  learning: 'book',
};

export default function WorshipScreen() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();
  const settings = useStore((s) => s.settings);
  const memorization = useStore((s) => s.memorization);
  const reviews = useStore((s) => s.reviews);
  const router = useRouter();
  const todayKey = useStore((s) => s.date);
  // A timestamp that advances while the screen is open: prayer status and
  // "today" must not freeze between renders, and the saved day moves at midnight.
  const [now, setNow] = useState(() => new Date());
  const nowIso = useMemo(() => now.toISOString(), [now]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const dueToday = reviews.filter((r) => !r.completedAt && r.scheduledAt.slice(0, 10) <= todayKey).length;
  const overdue = memorization.filter((m) => needsRevision(m, nowIso)).length;
  const activities = useStore((s) => s.activities);
  const dhikrSessions = useStore((s) => s.dhikr);
  const routines = useStore((s) => s.routines);
  const routineSteps = useStore((s) => s.routineSteps);
  const hadithReads = useStore((s) => s.hadithReads);
  const tafsirReads = useStore((s) => s.tafsirReads);
  const records = useStore((s) => s.records);
  const prayers = useStore((s) => s.prayers);
  const toggleActivity = useStore((s) => s.toggleActivity);
  const setActivityValue = useStore((s) => s.setActivityValue);
  const setActivityNotes = useStore((s) => s.setActivityNotes);

  const [noteFor, setNoteFor] = useState<Activity | null>(null);
  const [noteText, setNoteText] = useState('');

  const items = useMemo(
    () =>
      buildDayItems({
        date: now,
        dateKey: todayKey,
        todayKey,
        now,
        activities,
        records,
        prayers,
        times: scheduleFor(now, settings),
        settings,
      }),
    [now, todayKey, activities, records, prayers, settings],
  );

  const percent = dayPercent(items);
  const dueActivities = useMemo(
    () => activities.filter((a) => activityDue(a, now, settings.hijriOffset, settings)),
    [activities, now, settings],
  );
  // Quran, hadith and tafsir are shown once, in the reading card below: repeating
  // them in the activity list would show the same activity twice (Stage 3 §6).
  const READING_CATEGORIES: Category[] = ['quran', 'hadith', 'tafsir'];
  const grouped = ORDER.map((cat) => ({ cat, list: dueActivities.filter((a) => a.category === cat) })).filter(
    (g) => g.list.length > 0 && !READING_CATEGORIES.includes(g.cat),
  );

  // The activity's own unit, or its own title when it carries no unit: never a
  // placeholder that hides which wird the row belongs to.
  const unitLabel = useCallback(
    (act: Activity) => {
      const unit = (lang === 'ar' ? act.unitAr ?? '' : act.unitEn ?? '').trim();
      if (unit) return unit;
      return lang === 'ar' ? act.titleAr : act.titleEn;
    },
    [lang],
  );

  const sunnahActivities = useMemo(() => dueActivities.filter((a) => a.category === 'sunnah'), [dueActivities]);
  const sunnahDone = sunnahActivities.filter((a) => (records[a.id]?.value ?? 0) >= (a.tracking === 'boolean' ? 1 : a.target)).length;
  const sunnahTotal = sunnahActivities.length;
  const sunnahPercent = sunnahTotal ? Math.round((sunnahDone / sunnahTotal) * 100) : 0;
  const fastingToday = fastingKind(now, settings.hijriOffset);
  const fastingTodayLabel =
    fastingToday === 'none'
      ? t('sunnah.fastingNotRecommended')
      : (records[activities.find((a) => a.category === 'fasting')?.id ?? '']?.completed
          ? t('fasting.fasted')
          : t('sunnah.fastingRecommended'));

  const readingRows = useMemo(() => {
    const todayIso = todayKey;
    const target = (cat: Category) => dueActivities.find((a) => a.category === cat) ?? null;
    const progressFor = (cat: Category, count: number) => {
      const act = target(cat);
      const value = act ? records[act.id]?.value ?? 0 : count;
      const shown = Math.max(value, count);
      if (!act) return `${latinDigits(String(shown))}`;
      return `${latinDigits(String(shown))} / ${latinDigits(String(act.target))}`;
    };
    const hadithToday = hadithReads.filter((r) => r.readAt.slice(0, 10) === todayIso).length;
    const tafsirToday = tafsirReads.filter((r) => r.readAt.slice(0, 10) === todayIso).length;
    const quranAct = target('quran');
    const quranValue = quranAct ? records[quranAct.id]?.value ?? 0 : 0;
    return [
      {
        key: 'quran',
        title: t('quran.title'),
        subtitle: quranAct ? unitLabel(quranAct) : t('plan.noTarget'),
        progress: quranAct ? `${latinDigits(String(quranValue))} / ${latinDigits(String(quranAct.target))}` : latinDigits(String(quranValue)),
        done: !!quranAct && quranValue >= quranAct.target,
        icon: 'book' as const,
        route: '/quran',
      },
      {
        key: 'hifz',
        title: t('hifz.title'),
        subtitle: memorization.length === 0 ? t('plan.empty') : `${t('hifz.total')}: ${latinDigits(String(memorization.length))}`,
        progress: memorization.length === 0 ? '—' : `${latinDigits(String(memorization.length))}`,
        done: memorization.length > 0 && dueToday === 0,
        icon: 'star' as const,
        route: '/quran/hifz',
      },
      {
        key: 'revision',
        title: t('plan.revision'),
        subtitle: `${t('plan.overdue')}: ${latinDigits(String(overdue))}`,
        progress: `${latinDigits(String(dueToday))}`,
        done: dueToday === 0,
        icon: 'list' as const,
        route: '/quran/revision',
      },
      {
        key: 'hadith',
        title: t('hadith.title'),
        subtitle: target('hadith') ? unitLabel(target('hadith')!) : t('plan.noTarget'),
        progress: progressFor('hadith', hadithToday),
        done: (() => {
          const act = target('hadith');
          return !!act && Math.max(records[act.id]?.value ?? 0, hadithToday) >= act.target;
        })(),
        icon: 'list' as const,
        route: '/hadith',
      },
      {
        key: 'tafsir',
        title: t('tafsir.title'),
        subtitle: target('tafsir') ? unitLabel(target('tafsir')!) : t('plan.noTarget'),
        progress: progressFor('tafsir', tafsirToday),
        done: (() => {
          const act = target('tafsir');
          return !!act && Math.max(records[act.id]?.value ?? 0, tafsirToday) >= act.target;
        })(),
        icon: 'book' as const,
        route: '/tafsir',
      },
    ];
  }, [dueActivities, records, memorization.length, dueToday, overdue, hadithReads, tafsirReads, t, unitLabel, todayKey]);

  const haptic = () => {
    if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
  };

  return (
    <Screen>
      <View style={styles.header}>
        <T variant="h1" weight="semibold">
          {t('worship.title')}
        </T>
        <T variant="small" color={colors.textFaint} style={{ marginTop: 2 }}>
          {`${weekdayName(now, lang)} · ${gregorianLabel(now, lang)}`}
        </T>
      </View>

      <View style={{ paddingHorizontal: space(4) }}>
        <Card>
          <View style={[styles.summary, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <ProgressRing percent={percent} size={92} stroke={9}>
              <T variant="title" weight="semibold">
                {percentLabel(percent, lang)}
              </T>
            </ProgressRing>
            <View style={{ flex: 1, gap: space(2) }}>
              <T variant="tiny" color={colors.textFaint} weight="medium" style={{ letterSpacing: 0.6 }}>
                {t('today.progress')}
              </T>
              <T variant="body" weight="medium">
                {`${t('worship.today')}: ${completedCount(items).completed} ${t('common.of')} ${completedCount(items).total}`}
              </T>
              <Meter percent={percent} height={5} />
            </View>
          </View>
        </Card>
      </View>

      <View style={{ marginTop: space(5) }}>
        <SectionHeader title={t('plan.reading')} />
        <View style={{ paddingHorizontal: space(4) }}>
          <Card padded={false}>
            {readingRows.map((r, idx) => (
              <Pressable
                key={r.key}
                onPress={() => router.push(r.route as never)}
                accessibilityRole="button"
                accessibilityLabel={r.title}
                style={[
                  styles.row,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                  idx < readingRows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                ]}
              >
                <View style={[styles.icon, { backgroundColor: r.done ? colors.primary : colors.primarySoft }]}>
                  <Icon name={r.icon} size={16} color={r.done ? colors.onPrimary : colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <T variant="small" weight="medium">
                    {r.title}
                  </T>
                  <T variant="tiny" color={colors.textFaint} style={{ marginTop: 2 }} numberOfLines={1}>
                    {r.subtitle}
                  </T>
                </View>
                <T variant="small" weight="semibold" color={r.done ? colors.primary : colors.textMuted} style={{ writingDirection: 'ltr' }}>
                  {r.progress}
                </T>
                <Icon name="chevron" size={14} color={colors.textFaint} flip={rtl} />
              </Pressable>
            ))}
          </Card>
        </View>
      </View>

      {routines.filter((r) => routineRunsOn(r, todayKey)).length ? (
        <View style={{ marginTop: space(5) }}>
          <SectionHeader title={t('routines.title')} action={t('common.all')} onAction={() => router.push('/routines')} />
          <View style={{ paddingHorizontal: space(4) }}>
            <Card padded={false}>
              {routines
                .filter((r) => routineRunsOn(r, todayKey))
                .slice(0, 4)
                .map((routine, idx, arr) => {
                  const steps = routineSteps.filter((s) => s.routineId === routine.id);
                  const progress = routineProgress({ steps, activities, records });
                  return (
                    <Pressable
                      key={routine.id}
                      onPress={() => router.push(`/routines/${routine.id}`)}
                      style={[
                        styles.row,
                        { flexDirection: rtl ? 'row-reverse' : 'row' },
                        idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                      ]}
                    >
                      <View style={[styles.icon, { backgroundColor: progress.status === 'completed' ? colors.primary : colors.primarySoft }]}>
                        <Icon name="list" size={16} color={progress.status === 'completed' ? colors.onPrimary : colors.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <T variant="small" weight="medium">
                          {lang === 'ar' ? routine.nameAr : routine.nameEn || routine.nameAr}
                        </T>
                        <Meter percent={progress.percent} height={4} />
                      </View>
                      <T variant="tiny" color={colors.textMuted}>
                        {`${latinDigits(String(progress.done))} / ${latinDigits(String(progress.total))}`}
                      </T>
                    </Pressable>
                  );
                })}
            </Card>
          </View>
        </View>
      ) : null}

      {grouped.map(({ cat, list }) => (
        <View key={cat} style={{ marginTop: space(5) }}>
          <SectionHeader
            title={
              cat === 'sunnah'
                ? `${t('cat.sunnah')} · ${latinDigits(String(sunnahDone))} / ${latinDigits(String(sunnahTotal))} · ${latinDigits(String(sunnahPercent))}%`
                : cat === 'fasting'
                  ? `${t('cat.fasting')} · ${fastingTodayLabel}`
                  : t(`cat.${cat}`)
            }
            action={cat === 'sunnah' ? t('common.all') : cat === 'fasting' ? t('common.all') : undefined}
            onAction={cat === 'sunnah' ? () => router.push('/prayers/sunnah') : cat === 'fasting' ? () => router.push('/fasting') : undefined}
          />
          <View style={{ paddingHorizontal: space(4) }}>
            {cat === 'adhkar' ? (
              // The adhkar get their own shape: one tile per counter, so morning
              // and evening read as two things to finish rather than two rows in
              // a list. Each tile opens the reader at its own group.
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: space(3) }}>
                {list.map((a) => {
                  // The reader writes its counts per card in the dhikr sessions, so
                  // the tile reads those — the activity's own record is only what
                  // the old stepper wrote, and nothing writes it any more.
                  const group = (a.key ?? '').replace('adhkar_', '') || 'day';
                  const progress = adhkarChaptersProgress(hisnGroupChapters(group), adhkarSessionsByCard(dhikrSessions));
                  const value = progress.done;
                  const goal = Math.max(1, progress.total);
                  const percent = progress.percent;
                  const finished = progress.total > 0 && value >= goal;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => router.push(`/adhkar/${group}` as never)}
                      accessibilityRole="button"
                      accessibilityLabel={lang === 'ar' ? a.titleAr : a.titleEn}
                      style={{
                        flex: 1,
                        gap: space(2),
                        padding: space(3),
                        borderRadius: radius.md,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      }}
                    >
                      <View style={[styles.icon, { backgroundColor: finished ? colors.primary : colors.primarySoft }]}>
                        <Icon name={finished ? 'check' : 'sun'} size={15} color={finished ? colors.onPrimary : colors.primary} />
                      </View>
                      <T variant="tiny" weight="medium" numberOfLines={2} style={{ minHeight: 30 }}>
                        {lang === 'ar' ? a.titleAr : a.titleEn}
                      </T>
                      <T variant="small" weight="semibold" color={finished ? colors.primary : colors.text} style={{ writingDirection: 'ltr' }}>
                        {`${latinDigits(String(value))} / ${latinDigits(String(goal))}`}
                      </T>
                      <Meter percent={percent} height={4} />
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Card padded={false}>
              {list.map((a, idx) => {
                const rec = records[a.id];
                const value = rec?.value ?? 0;
                const done = rec?.completed ?? false;
                return (
                  <View
                    key={a.id}
                    style={[
                      styles.row,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      idx < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <Pressable
                      onLongPress={() => {
                        setNoteFor(a);
                        setNoteText(rec?.notes ?? '');
                      }}
                      onPress={() => {
                        if (a.tracking === 'boolean') {
                          haptic();
                          toggleActivity(a.id);
                        }
                      }}
                      style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: space(3) }}
                    >
                      <View style={[styles.icon, { backgroundColor: done ? colors.primary : colors.primarySoft }]}>
                        <Icon name={CAT_ICON[a.category] ?? 'star'} size={16} color={done ? colors.onPrimary : colors.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T variant="body" weight="medium" color={done ? colors.textMuted : colors.text} numberOfLines={1}>
                          {lang === 'ar' ? a.titleAr : a.titleEn}
                        </T>
                        <View style={[styles.subRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                          <T variant="tiny" color={colors.textFaint} numberOfLines={1} style={{ flex: 1 }}>
                            {rec?.notes
                              ? rec.notes
                              : a.descAr || a.descEn
                                ? lang === 'ar'
                                  ? a.descAr
                                  : a.descEn
                                : `${a.target} ${lang === 'ar' ? a.unitAr ?? '' : a.unitEn ?? ''}`}
                          </T>
                          <Pressable
                            onPress={() => {
                              setNoteFor(a);
                              setNoteText(rec?.notes ?? '');
                            }}
                            hitSlop={8}
                            style={styles.noteBtn}
                            accessibilityRole="button"
                            accessibilityLabel={t('common.notes')}
                          >
                            <Icon name="edit" size={13} color={rec?.notes ? colors.primary : colors.textFaint} />
                          </Pressable>
                        </View>
                      </View>
                    </Pressable>
                    {a.tracking === 'boolean' ? (
                      <CheckCircle
                        checked={done}
                        onPress={() => {
                          haptic();
                          toggleActivity(a.id);
                        }}
                      />
                    ) : (
                      <Stepper value={value} max={a.target} onChange={(v) => { haptic(); setActivityValue(a.id, v); }} />
                    )}
                  </View>
                );
              })}
              </Card>
            )}

          </View>
        </View>
      ))}

      <Sheet open={noteFor !== null} onClose={() => setNoteFor(null)} title={noteFor ? (lang === 'ar' ? noteFor.titleAr : noteFor.titleEn) : ''}>
        <TextInput
          value={noteText}
          onChangeText={setNoteText}
          placeholder={t('prayer.notesPlaceholder')}
          placeholderTextColor={colors.textFaint}
          multiline
          style={[
            styles.input,
            { borderColor: colors.border, color: colors.text, textAlign: rtl ? 'right' : 'left', backgroundColor: colors.surface },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null,
          ]}
        />
        <Pressable
          onPress={() => {
            if (noteFor) setActivityNotes(noteFor.id, noteText);
            setNoteFor(null);
          }}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}
        >
          <T variant="body" weight="semibold" color={colors.onPrimary}>
            {t('common.save')}
          </T>
        </Pressable>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  subRow: { alignItems: 'center', gap: space(2), marginTop: 2 },
  noteBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: { paddingHorizontal: space(5), paddingBottom: space(4) },
  summary: { alignItems: 'center', gap: space(4) },
  row: { alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3.5), gap: space(3) },
  icon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 80, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space(3), fontFamily: 'PlexRegular', fontSize: 15, textAlignVertical: 'top' },
  saveBtn: { marginTop: space(4), height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
