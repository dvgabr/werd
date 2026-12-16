import { dayKey } from '../src/lib/format';
import { CounterReset } from '../src/components/CounterReset';
import { counterResetPlan, resetDisplayedCounters } from '../src/lib/counter-reset';
import { dhikrForDate } from '../src/db/repositories';
import { weekdayShort } from '../src/lib/hijri';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { T } from '../src/components/Text';
import { Icon } from '../src/components/Icon';
import { Button, Field, Segmented, SwitchRow } from '../src/components/controls';
import { Card, PageHeader, Screen, SectionHeader } from '../src/components/layout';
import { Sheet } from '../src/components/Sheet';
import { ProgressRing } from '../src/components/ProgressRing';
import { WeekBars } from '../src/components/Bars';
import { Stat } from '../src/components/Stat';
import { minTouch, radius, space } from '../src/theme';
import { useAudioPlayer } from 'expo-audio';
import { COMPLETION_SOUNDS, COMPLETION_VIBES, completionToggles, roundState, tapCue, tasbeehPhrases, withCompletionToggle, type TasbeehPhrase } from '../src/lib/tasbeeh';
import { buzz, buzzDone } from '../src/lib/feedback';
import type { TasbeehCompletion, TasbeehCompletionSound, TasbeehCompletionVibe } from '../src/types';

const TARGETS = [33, 99, 100, 1000];

type Phrase = TasbeehPhrase;

export default function Tasbeeh() {
  const { colors } = useTheme();
  const { t, rtl, lang } = useI18n();

  const dhikr = useStore((s) => s.dhikr);
  const customDhikr = useStore((s) => s.customDhikr);
  const setTasbeehCount = useStore((s) => s.setTasbeehCount);
  const addCustomDhikr = useStore((s) => s.addCustomDhikr);
  const removeCustomDhikr = useStore((s) => s.removeCustomDhikr);
  const tasbeehWeek = useStore((s) => s.tasbeehWeek);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);

  const tickSound = useAudioPlayer(require('../assets/sounds/tick.wav'));
  const completeSound = useAudioPlayer(require('../assets/sounds/complete.wav'));
  const bellSound = useAudioPlayer(require('../assets/sounds/bell.wav'));
  const chimeSound = useAudioPlayer(require('../assets/sounds/chime.wav'));
  const softSound = useAudioPlayer(require('../assets/sounds/soft.wav'));

  const phrases: Phrase[] = useMemo(() => tasbeehPhrases(customDhikr), [customDhikr]);

  // The saved phrase is read from the database after the first render. Until the
  // user taps one, follow the saved id; afterwards the session choice wins.
  const [chosenId, setChosenId] = useState<string | null>(null);
  const wantedId = chosenId ?? settings.lastTasbeehId ?? 'm17';
  const phrase = phrases.find((p) => p.id === wantedId) ?? phrases[0];

  const choosePhrase = (id: string) => {
    setChosenId(id);
    setShowCustomTarget(false);
    setCustomTarget('');
    updateSettings({ lastTasbeehId: id }).catch(() => {});
  };

  const session = dhikr[`tasbeeh_${phrase?.id ?? ''}`];
  const count = session?.count ?? 0;

  const [customTarget, setCustomTarget] = useState('');
  const [showCustomTarget, setShowCustomTarget] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [newTarget, setNewTarget] = useState('33');
  const [addError, setAddError] = useState('');
  const [week, setWeek] = useState<{ date: string; total: number }[]>([]);

  // Target follows the chosen phrase and its saved session until the user picks
  // another number; keying the override by phrase id drops it automatically.
  const [targetOverride, setTargetOverride] = useState<{ id: string; value: number } | null>(null);
  const savedTarget = dhikr[`tasbeeh_${phrase?.id ?? ''}`]?.target ?? phrase?.target ?? 33;
  const target = targetOverride && targetOverride.id === phrase?.id ? targetOverride.value : savedTarget;

  const completion: TasbeehCompletion = settings.tasbeehCompletion ?? 'both';
  // Two switches over one stored value: each one is on its own, and turning both
  // off is a real state ('off') rather than a disabled control.
  const toggles = completionToggles(completion);
  const completionSound: TasbeehCompletionSound = settings.tasbeehCompletionSound ?? 'complete';
  const completionVibe: TasbeehCompletionVibe = settings.tasbeehCompletionVibe ?? 'long';
  const feedbackWhen = settings.adhkarFeedbackWhen === 'complete' ? 'complete' : 'each';

  const refreshWeek = async () => {
    setWeek(await tasbeehWeek(7));
  };

  useEffect(() => {
    let alive = true;
    tasbeehWeek(7).then((w) => {
      if (alive) setWeek(w);
    });
    return () => {
      alive = false;
    };
  }, [tasbeehWeek]);

  const completionPlayer = (sound: TasbeehCompletionSound) =>
    sound === 'bell' ? bellSound : sound === 'chime' ? chimeSound : sound === 'soft' ? softSound : completeSound;

  const playSound = async (sound: 'tick' | TasbeehCompletionSound) => {
    try {
      const player = sound === 'tick' ? tickSound : completionPlayer(sound);
      await player.seekTo(0);
      player.play();
    } catch {
      // A missing audio device must never block counting.
    }
  };

  const tap = () => {
    if (!phrase) return;
    const next = count + 1;
    const cue = tapCue({
      previous: count,
      next,
      target,
      tapHaptics: settings.tasbeehHaptics,
      tapSound: settings.tasbeehSound,
      completion,
      // The same timing choice the adhkar use, so the app has one model.
      when: settings.adhkarFeedbackWhen === 'complete' ? 'complete' : 'each',
    });
    if (cue.haptic === 'done') buzzDone(completionVibe);
    else if (cue.haptic) buzz(cue.haptic);
    if (cue.sound) playSound(cue.sound === 'complete' ? completionSound : 'tick');
    setTasbeehCount(phrase.id, next, target);
    setWeek((prev) => (prev.length ? prev.map((d, i) => (i === prev.length - 1 ? { ...d, total: d.total + 1 } : d)) : prev));
  };

  const previewFeedback = () => {
    if (toggles.vibrate) buzzDone(completionVibe);
    if (toggles.sound) playSound(completionSound);
  };

  const applyTarget = (n: number) => {
    if (!phrase) return;
    const value = Math.max(1, Math.round(n));
    setTargetOverride({ id: phrase.id, value });
    setShowCustomTarget(false);
    setCustomTarget('');
    setTasbeehCount(phrase.id, count, value);
  };

  const resetDate = useStore((s) => s.date);
  const resetPlan = counterResetPlan(resetDate, [`tasbeeh_${phrase.id}`], session ? { [session.dhikrId]: session } : {});
  const reset = async () => {
    const ok = await resetDisplayedCounters(resetDate, resetPlan, () => {
      const active = useStore.getState().date;
      return active === dayKey() ? active : '';
    }, () => setTasbeehCount(phrase.id, 0, target), dhikrForDate);
    if (ok) refreshWeek();
    return ok;
  };

  const saveCustom = async () => {
    const text = newText.trim();
    const value = Number(newTarget);
    if (text.length < 2) {
      setAddError(t('tasbeeh.textError'));
      return;
    }
    if (!Number.isFinite(value) || value < 1) {
      setAddError(t('tasbeeh.targetError'));
      return;
    }
    const rec = await addCustomDhikr(text, value);
    setAddOpen(false);
    setNewText('');
    setNewTarget('33');
    setAddError('');
    choosePhrase(rec.id);
  };

  const removePhrase = async (id: string) => {
    await removeCustomDhikr(id);
    if (phrase?.id === id) choosePhrase('m17');
  };

  const round = roundState(count, target, settings.tasbeehRounds);
  // The badge on the stroke shows the current round even when round mode is off,
  // where the counter itself keeps running past the target.
  const badgeRound = roundState(count, target, true).round;
  const percent = round.percent;
  const reached = round.roundComplete;
  const todayTotal = week.length ? week[week.length - 1].total : count;
  const weekTotal = week.reduce((sum, d) => sum + d.total, 0);
  const peak = Math.max(1, ...week.map((d) => d.total));
  const activeDays = week.filter((d) => d.total > 0).length;
  const dailyAverage = week.length ? Math.round(weekTotal / week.length) : 0;
  const best = week.reduce<{ date: string; total: number } | null>(
    (top, day) => (day.total > (top?.total ?? 0) ? day : top),
    null,
  );
  const bestDay = best && best.total > 0 ? `${weekdayShort(new Date(`${best.date}T12:00:00`), lang)} · ${best.total}` : '—';
  const bars = week.map((d, i) => ({
    label: weekdayShort(new Date(`${d.date}T12:00:00`), lang),
    percent: (d.total / peak) * 100,
    active: i === week.length - 1,
  }));

  return (
    <Screen>
      <PageHeader
        title={t('tasbeeh.title')}
        subtitle={t('tasbeeh.subtitle')}
        actions={
          <>
            <Pressable
              onPress={() => setAnalyticsOpen(true)}
              hitSlop={8}
              style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityRole="button"
              accessibilityLabel={t('tasbeeh.openAnalytics')}
            >
              <Icon name="chart" size={18} color={colors.text} />
            </Pressable>
            <Pressable
              onPress={() => setSettingsOpen(true)}
              hitSlop={8}
              style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
              accessibilityRole="button"
              accessibilityLabel={t('tasbeeh.openSettings')}
            >
              <Icon name="sliders" size={18} color={colors.text} />
            </Pressable>
          </>
        }
      />

      <View style={{ paddingHorizontal: space(4) }}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={[styles.picker, { borderColor: colors.border, backgroundColor: colors.surface, flexDirection: rtl ? 'row-reverse' : 'row' }]}
          accessibilityRole="button"
          accessibilityLabel={t('tasbeeh.change')}
        >
          <View style={{ flex: 1 }}>
            <T variant="tiny" color={colors.textFaint}>
              {t('tasbeeh.pick')}
            </T>
            <T variant="body" weight="medium" numberOfLines={1} style={{ marginTop: space(1) }}>
              {phrase?.title ?? ''}
            </T>
          </View>
          <Icon name="chevron" size={16} color={colors.textFaint} flip={rtl} />
        </Pressable>
      </View>

      <Pressable onPress={tap} style={[styles.center, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel={t('tasbeeh.tap')}>
        <View style={styles.ringWrap}>
          <ProgressRing
            percent={percent}
            size={224}
            stroke={16}
            track={colors.ringTrack}
            trackStroke={8}
            color={reached ? colors.success : colors.primary}
            resetOnComplete
            tip={
              <View
                style={[
                  styles.tipBadge,
                  {
                    backgroundColor: reached ? colors.success : colors.primary,
                    borderColor: colors.bg,
                  },
                ]}
              >
                <T variant="tiny" weight="semibold" color={colors.onPrimary}>
                  {String(badgeRound)}
                </T>
              </View>
            }
          >
            <T variant="display" style={{ fontFamily: 'PlexSemiBold', fontSize: 64, lineHeight: 76, writingDirection: 'ltr' }} color={colors.primary}>
              {String(round.inRound)}
            </T>
            <T variant="small" color={colors.textFaint}>
              {`${t('common.of')} ${target}`}
            </T>
          </ProgressRing>
        </View>
        <T variant="body" color={colors.textMuted} align="center" numberOfLines={2} style={{ marginTop: space(4), paddingHorizontal: space(6) }}>
          {phrase ? (phrase.custom ? phrase.text : phrase.title) : ''}
        </T>
        <T variant="body" weight="semibold" color={reached ? colors.success : colors.primary} style={{ marginTop: space(2) }}>
          {reached ? t('tasbeeh.reached') : t('counterReset.tap')}
        </T>
        {settings.tasbeehShowTotal ? (
          <View style={[styles.metaRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <T variant="small" muted style={styles.ltrNumbers}>
              {`${t('tasbeeh.total')} ${round.total}`}
            </T>
            {settings.tasbeehRounds ? (
              <>
                <T variant="small" color={colors.textFaint}>
                  ·
                </T>
                <T variant="small" muted style={styles.ltrNumbers}>
                  {t('tasbeeh.round', { n: round.round })}
                </T>
              </>
            ) : null}
          </View>
        ) : null}
      </Pressable>

      <View style={{ paddingHorizontal: space(4), gap: space(2) }}>
        <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {TARGETS.map((n) => (
            <Pressable
              key={n}
              onPress={() => applyTarget(n)}
              style={[styles.targetPill, { borderColor: target === n ? colors.primary : colors.border, backgroundColor: target === n ? colors.primary : 'transparent' }]}
              accessibilityRole="button"
              accessibilityState={{ selected: target === n }}
            >
              <T variant="small" weight={target === n ? 'semibold' : 'regular'} color={target === n ? colors.onPrimary : colors.textMuted}>
                {String(n)}
              </T>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setShowCustomTarget((v) => !v)}
            style={[styles.targetPill, { borderColor: colors.border }]}
            accessibilityRole="button"
            accessibilityLabel={t('tasbeeh.customTarget')}
          >
            <T variant="tiny" color={colors.textMuted}>
              {TARGETS.includes(target) ? t('tasbeeh.customTarget') : String(target)}
            </T>
          </Pressable>
        </View>

        {showCustomTarget ? (
          <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <Field
              value={customTarget}
              onChangeText={setCustomTarget}
              placeholder="50"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
              style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              accessibilityLabel={t('tasbeeh.customTarget')}
            />
            <Button label={t('common.save')} onPress={() => applyTarget(Number(customTarget) || target)} style={{ flex: 1 }} />
          </View>
        ) : null}
      </View>

      <CounterReset scope="phrase" disabled={!resetPlan.length || resetDate !== dayKey()} onConfirm={reset}
        style={{ paddingHorizontal: space(4), marginTop: space(4) }} />

      {/* Settings: everything that changes how the counter behaves lives here, so
          the counting screen stays a single large target. */}
      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('tasbeeh.settingsTitle')}>
        <View style={{ gap: space(3) }}>
          <SectionHeader title={t('tasbeeh.feedbackSection')} />
          <Card>
            <SwitchRow
              label={t('tasbeeh.haptics')}
              sub={Platform.OS === 'web' ? t('tasbeeh.hapticsWeb') : t('tasbeeh.hapticsSub')}
              value={settings.tasbeehHaptics}
              onValueChange={(v) => updateSettings({ tasbeehHaptics: v }).catch(() => {})}
            />
            <SwitchRow
              label={t('tasbeeh.sound')}
              sub={t('tasbeeh.soundSub')}
              value={settings.tasbeehSound}
              onValueChange={(v) => updateSettings({ tasbeehSound: v }).catch(() => {})}
            />
          </Card>
          <T variant="tiny" color={colors.textFaint}>
            {t('tasbeeh.perTapHint')}
          </T>

          <SectionHeader title={t('tasbeeh.completionSection')} />
          <Card>
            <SwitchRow
              label={t('tasbeeh.completionVibe')}
              sub={t('tasbeeh.completionVibeSub')}
              value={toggles.vibrate}
              onValueChange={(v) =>
                updateSettings({ tasbeehCompletion: withCompletionToggle(completion, { vibrate: v }) }).catch(() => {})
              }
            />
            {toggles.vibrate ? (
              <View style={{ marginTop: space(2) }}>
                <Segmented<TasbeehCompletionVibe>
                  options={COMPLETION_VIBES.map((v) => ({ key: v, label: t(`tasbeeh.vibe.${v}`) }))}
                  value={completionVibe}
                  onChange={(v) => {
                    updateSettings({ tasbeehCompletionVibe: v }).catch(() => {});
                    buzzDone(v);
                  }}
                />
              </View>
            ) : null}
            <SwitchRow
              label={t('tasbeeh.completionSound2')}
              sub={t('tasbeeh.completionSoundSub')}
              value={toggles.sound}
              onValueChange={(v) =>
                updateSettings({ tasbeehCompletion: withCompletionToggle(completion, { sound: v }) }).catch(() => {})
              }
            />
            {toggles.sound ? (
              <View style={{ marginTop: space(2) }}>
                <Segmented<TasbeehCompletionSound>
                  options={COMPLETION_SOUNDS.map((s) => ({ key: s, label: t(`tasbeeh.sound.${s}`) }))}
                  value={completionSound}
                  onChange={(s) => {
                    updateSettings({ tasbeehCompletionSound: s }).catch(() => {});
                    playSound(s);
                  }}
                />
              </View>
            ) : null}
            <Button
              label={t('tasbeeh.tryFeedback')}
              icon="bell"
              variant="secondary"
              onPress={previewFeedback}
              style={{ marginTop: space(3) }}
            />
          </Card>

          <View style={{ gap: space(2) }}>
            <T variant="body" weight="medium">
              {t('adhkar.feedbackWhen')}
            </T>
            <T variant="tiny" color={colors.textFaint}>
              {t('tasbeeh.feedbackWhenSub')}
            </T>
            <Segmented<'each' | 'complete'>
              options={[
                { key: 'each', label: t('adhkar.feedbackEach') },
                { key: 'complete', label: t('tasbeeh.feedbackCompleteRound', { n: target }) },
              ]}
              value={feedbackWhen}
              onChange={(v) => updateSettings({ adhkarFeedbackWhen: v }).catch(() => {})}
            />
            <Button label={t('tasbeeh.tryFeedback')} icon="bell" variant="secondary" onPress={previewFeedback} />
          </View>

          <SectionHeader title={t('tasbeeh.countingSection')} />
          <Card>
            <SwitchRow
              label={t('tasbeeh.rounds')}
              sub={t('tasbeeh.roundsSub')}
              value={settings.tasbeehRounds}
              onValueChange={(v) => updateSettings({ tasbeehRounds: v }).catch(() => {})}
            />
            <SwitchRow
              label={t('tasbeeh.showTotal')}
              sub={t('tasbeeh.showTotalSub')}
              value={settings.tasbeehShowTotal}
              onValueChange={(v) => updateSettings({ tasbeehShowTotal: v }).catch(() => {})}
            />
          </Card>

          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(1) }}>
            {t('tasbeeh.feedbackNote')}
          </T>
        </View>
      </Sheet>

      {/* Analytics: a compact read of the same week the tab screens use. */}
      <Sheet open={analyticsOpen} onClose={() => setAnalyticsOpen(false)} title={t('tasbeeh.analyticsTitle')}>
        <View style={{ gap: space(3) }}>
          <Card>
            <View style={[styles.statsHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Stat label={t('tasbeeh.today')} value={String(todayTotal)} />
              <Stat label={t('tasbeeh.week')} value={String(weekTotal)} />
              {reached ? <Icon name="check" size={18} color={colors.success} /> : null}
            </View>
            <View style={{ marginTop: space(3) }}>
              <WeekBars data={bars.length ? bars : [{ label: '', percent: 0 }]} />
            </View>
          </Card>

          <Card>
            <View style={{ gap: space(3) }}>
              <View style={[styles.statRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Stat label={t('tasbeeh.bestDay')} value={bestDay} />
                <Stat label={t('tasbeeh.dailyAverage')} value={String(dailyAverage)} />
              </View>
              <View style={[styles.statRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Stat label={t('tasbeeh.activeDays')} value={`${activeDays} / ${week.length || 7}`} />
                <Stat label={t('tasbeeh.sessionTotal')} value={String(round.total)} />
              </View>
            </View>
          </Card>

          <T variant="tiny" color={colors.textFaint}>
            {weekTotal > 0 ? t('tasbeeh.analyticsHint') : t('tasbeeh.noData')}
          </T>
        </View>
      </Sheet>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('tasbeeh.pick')}>
        <View style={{ gap: space(2) }}>
          <SectionHeader title={t('tasbeeh.presets')} />
          {phrases.filter((p) => !p.custom).map((p) => (
            <Pressable
              key={p.id}
              onPress={() => {
                choosePhrase(p.id);
                setPickerOpen(false);
              }}
              style={[styles.option, { borderColor: colors.border, backgroundColor: phrase?.id === p.id ? colors.primarySoft : 'transparent' }]}
              accessibilityRole="button"
            >
              <T variant="small" weight={phrase?.id === p.id ? 'semibold' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>
                {p.title}
              </T>
              {phrase?.id === p.id ? <Icon name="check" size={14} color={colors.primary} /> : null}
            </Pressable>
          ))}

          <SectionHeader title={t('tasbeeh.mine')} />
          {phrases.filter((p) => p.custom).length === 0 ? (
            <T variant="tiny" color={colors.textFaint}>
              {t('tasbeeh.noCustom')}
            </T>
          ) : (
            phrases
              .filter((p) => p.custom)
              .map((p) => (
                <View key={p.id} style={[styles.option, { borderColor: colors.border, backgroundColor: phrase?.id === p.id ? colors.primarySoft : 'transparent' }]}>
                  <Pressable
                    onPress={() => {
                      choosePhrase(p.id);
                      setPickerOpen(false);
                    }}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                  >
                    <T variant="small" numberOfLines={1}>
                      {p.title}
                    </T>
                  </Pressable>
                  <Pressable onPress={() => removePhrase(p.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('tasbeeh.delete')}>
                    <Icon name="trash" size={15} color={colors.textFaint} />
                  </Pressable>
                </View>
              ))
          )}

          <Button
            label={t('tasbeeh.add')}
            icon="plus"
            variant="secondary"
            onPress={() => {
              setPickerOpen(false);
              setAddOpen(true);
            }}
          />
        </View>
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={t('tasbeeh.add')}>
        <View style={{ gap: space(3) }}>
          <View>
            <T variant="tiny" color={colors.textFaint}>
              {t('tasbeeh.text')}
            </T>
            <Field
              value={newText}
              onChangeText={(v) => {
                setNewText(v);
                setAddError('');
              }}
              multiline
              placeholder={t('tasbeeh.textPlaceholder')}
              placeholderTextColor={colors.textFaint}
              style={[styles.textArea, { borderColor: colors.border, color: colors.text }]}
              accessibilityLabel={t('tasbeeh.text')}
            />
          </View>
          <View>
            <T variant="tiny" color={colors.textFaint}>
              {t('tasbeeh.target')}
            </T>
            <Field
              value={newTarget}
              onChangeText={(v) => {
                setNewTarget(v);
                setAddError('');
              }}
              keyboardType="number-pad"
              style={[styles.input, { borderColor: colors.border, color: colors.text, width: 120, marginTop: space(2) }]}
              accessibilityLabel={t('tasbeeh.target')}
            />
          </View>
          {addError ? (
            <T variant="tiny" color={colors.error}>
              {addError}
            </T>
          ) : null}
          <Button label={t('tasbeeh.save')} onPress={saveCustom} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: minTouch, height: minTouch, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  tipBadge: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: { alignItems: 'center', gap: space(4), marginTop: space(2) },
  ltrNumbers: { writingDirection: 'ltr' },
  picker: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3), borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  center: { alignItems: 'center', justifyContent: 'center', margin: space(4), borderRadius: radius.xl, borderWidth: 1, paddingVertical: space(5) },
  row: { alignItems: 'center', gap: space(2), flexWrap: 'wrap' },
  targetPill: { minWidth: minTouch, minHeight: minTouch, paddingHorizontal: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  input: { height: 44, minWidth: 80, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), fontFamily: 'PlexMedium', fontSize: 16, textAlign: 'center', writingDirection: 'ltr' },
  statsHead: { alignItems: 'center', gap: space(3) },
  statRow: { alignItems: 'center', gap: space(3) },
  option: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  textArea: { minHeight: 88, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space(3), marginTop: space(2), fontFamily: 'PlexRegular', fontSize: 16, textAlignVertical: 'top' },
});
