import { weekdayShort } from '../src/lib/hijri';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useStore } from '../src/store';
import { useTheme } from '../src/theme/useTheme';
import { useI18n } from '../src/i18n';
import { T } from '../src/components/Text';
import { Icon } from '../src/components/Icon';
import { Button } from '../src/components/controls';
import { Card, PageHeader, Screen, SectionHeader } from '../src/components/layout';
import { Sheet } from '../src/components/Sheet';
import { ProgressRing } from '../src/components/ProgressRing';
import { WeekBars } from '../src/components/Bars';
import { radius, space } from '../src/theme';
import { adhkar } from '../src/data/content';
import { SwitchRow } from '../src/components/controls';
import { useAudioPlayer } from 'expo-audio';
import { BUILTIN_PHRASES, displayTitle, feedbackFor, missingBuiltins, roundState } from '../src/lib/tasbeeh';

const PRESET_IDS = ['m17', 'm22', 'm6', 'a6'];
const TARGETS = [33, 99, 100, 1000];

const buzz = (kind: 'tap' | 'done') => {
  // Vibration does not exist in a browser; the screen says so.
  if (Platform.OS === 'web') return;
  if (kind === 'done') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

type Phrase = { id: string; title: string; text: string; target: number; custom: boolean };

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

  const phrases: Phrase[] = useMemo(() => {
    const presets: Phrase[] = PRESET_IDS.map((id) => {
      const item = adhkar.find((a) => a.id === id);
      return {
        id,
        title: displayTitle(id, item?.title ?? id),
        text: item?.text ?? '',
        target: item && item.count > 1 ? item.count : 33,
        custom: false,
      };
    }).filter((p) => p.title !== p.id);
    const mine: Phrase[] = customDhikr.map((c) => ({ id: c.id, title: c.text, text: c.text, target: c.target, custom: true }));
    // Short tasbeeh phrases are added unless the user already has them, compared
    // without diacritics so the same phrase never appears twice.
    const existing = [...presets.map((p) => p.text), ...mine.map((p) => p.text)];
    const builtins: Phrase[] = missingBuiltins(existing).map((phrase) => ({
      id: phrase.id,
      title: phrase.text,
      text: phrase.text,
      target: phrase.target,
      custom: false,
    }));
    return [...presets, ...builtins, ...mine];
  }, [customDhikr]);

  const [phraseId, setPhraseId] = useState(settings.lastTasbeehId || 'm17');
  const phrase = phrases.find((p) => p.id === phraseId) ?? phrases[0];

  const choosePhrase = (id: string) => {
    setPhraseId(id);
    updateSettings({ lastTasbeehId: id }).catch(() => {});
  };

  // a custom dhikr may still be loading when the screen mounts: fall back once it is known
  useEffect(() => {
    if (!phrases.length) return;
    // The saved phrase is read from the database after the first render, so the
    // screen used to sit on the default phrase and then save that over the choice.
    const want = settings.lastTasbeehId;
    if (want && want !== phraseId && phrases.some((p) => p.id === want)) {
      setPhraseId(want);
      return;
    }
    if (phrases.some((p) => p.id === phraseId)) return;
    setPhraseId(phrases[0].id);
     
  }, [phrases, phraseId, settings.lastTasbeehId]);

  const session = dhikr[`tasbeeh_${phrase?.id ?? ''}`];
  const count = session?.count ?? 0;

  const [target, setTarget] = useState(33);
  const [customTarget, setCustomTarget] = useState('');
  const [showCustomTarget, setShowCustomTarget] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newText, setNewText] = useState('');
  const [newTarget, setNewTarget] = useState('33');
  const [addError, setAddError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [week, setWeek] = useState<{ date: string; total: number }[]>([]);

  // keep the target in step with the chosen phrase and its saved session
  useEffect(() => {
    if (!phrase) return;
    const saved = dhikr[`tasbeeh_${phrase.id}`];
    setTarget(saved?.target ?? phrase.target);
    setConfirmReset(false);
    setShowCustomTarget(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phrase?.id]);

  const refreshWeek = useCallback(async () => {
    setWeek(await tasbeehWeek(7));
  }, [tasbeehWeek]);

  useEffect(() => {
    refreshWeek();
  }, [refreshWeek]);

  const tap = () => {
    if (!phrase) return;
    const next = count + 1;
    const feedback = feedbackFor({
      previous: count,
      next,
      target,
      haptics: settings.tasbeehHaptics,
      sound: settings.tasbeehSound,
    });
    if (feedback !== 'none') buzz(feedback === 'complete' ? 'done' : 'tap');
    if (feedback === 'complete' && settings.tasbeehSound) {
      try {
        completeSound.seekTo(0);
        completeSound.play();
      } catch {
        // A missing audio device must never block counting.
      }
    } else if (feedback === 'tick' && settings.tasbeehSound) {
      try {
        tickSound.seekTo(0);
        tickSound.play();
      } catch {
        // same: counting continues
      }
    }
    setTasbeehCount(phrase.id, next, target);
    setWeek((prev) => (prev.length ? prev.map((d, i) => (i === prev.length - 1 ? { ...d, total: d.total + 1 } : d)) : prev));
  };

  const applyTarget = (n: number) => {
    const value = Math.max(1, Math.round(n));
    setTarget(value);
    setShowCustomTarget(false);
    setCustomTarget('');
    setTasbeehCount(phrase.id, count, value);
  };

  const reset = async () => {
    await setTasbeehCount(phrase.id, 0, target);
    setConfirmReset(false);
    refreshWeek();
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
    if (phraseId === id) choosePhrase('m17');
  };

  const round = roundState(count, target, settings.tasbeehRounds);
  const percent = round.percent;
  const reached = round.roundComplete;
  const todayTotal = week.length ? week[week.length - 1].total : count;
  const weekTotal = week.reduce((sum, d) => sum + d.total, 0);
  const peak = Math.max(1, ...week.map((d) => d.total));
  const bars = week.map((d, i) => ({
    label: weekdayShort(new Date(`${d.date}T12:00:00`), lang),
    percent: (d.total / peak) * 100,
    active: i === week.length - 1,
  }));

  return (
    <Screen>
      <PageHeader title={t('tasbeeh.title')} subtitle={t('tasbeeh.subtitle')} />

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
            <T variant="body" weight="medium" numberOfLines={1} style={{ marginTop: 2 }}>
              {phrase?.title ?? ''}
            </T>
          </View>
          <Icon name="chevron" size={16} color={colors.textFaint} />
        </Pressable>
      </View>

      <Pressable onPress={tap} style={styles.center} accessibilityRole="button" accessibilityLabel={t('tasbeeh.tap')}>
        <ProgressRing percent={percent} size={248} stroke={12} color={reached ? colors.success : colors.primary}>
          <T variant="display" style={{ fontSize: 76, lineHeight: 96, writingDirection: 'ltr' }} color={colors.primary}>
            {String(round.inRound)}
          </T>
          <T variant="small" color={colors.textFaint}>
            {`${t('common.of')} ${target}`}
          </T>
          {settings.tasbeehRounds ? (
            <T variant="tiny" color={colors.primary} style={{ marginTop: 2 }}>
              {t('tasbeeh.round', { n: round.round })}
            </T>
          ) : null}
        </ProgressRing>
        <T variant="body" color={colors.textMuted} align="center" numberOfLines={2} style={{ marginTop: space(4), paddingHorizontal: space(6) }}>
          {phrase ? (phrase.custom ? phrase.text : phrase.title) : ''}
        </T>
        <T variant="tiny" color={reached ? colors.success : colors.textFaint} style={{ marginTop: space(2) }}>
          {reached ? t('tasbeeh.reached') : t('tasbeeh.tapHint')}
        </T>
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
      </Pressable>

      <View style={{ paddingHorizontal: space(4) }}>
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
          <SwitchRow
            label={t('tasbeeh.rounds')}
            sub={t('tasbeeh.roundsSub')}
            value={settings.tasbeehRounds}
            onValueChange={(v) => updateSettings({ tasbeehRounds: v }).catch(() => {})}
          />
          <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
            {t('tasbeeh.feedbackNote')}
          </T>
        </Card>
      </View>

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
            <TextInput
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

        <Card>
          <View style={[styles.statsHead, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('tasbeeh.today')}
              </T>
              <T variant="title" weight="semibold">
                {String(todayTotal)}
              </T>
            </View>
            <View style={{ flex: 1 }}>
              <T variant="tiny" color={colors.textFaint}>
                {t('tasbeeh.week')}
              </T>
              <T variant="title" weight="semibold">
                {String(weekTotal)}
              </T>
            </View>
            {reached ? <Icon name="check" size={18} color={colors.success} /> : null}
          </View>
          <View style={{ marginTop: space(3) }}>
            <WeekBars data={bars.length ? bars : [{ label: '', percent: 0 }]} />
          </View>
        </Card>

        <View style={[styles.row, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {confirmReset ? (
            <>
              <Button label={t('tasbeeh.confirmReset')} onPress={reset} style={{ flex: 1 }} />
              <Button label={t('common.cancel')} variant="ghost" onPress={() => setConfirmReset(false)} style={{ flex: 1 }} />
            </>
          ) : (
            <Button label={t('adhkar.reset')} variant="ghost" icon="close" onPress={() => setConfirmReset(true)} style={{ flex: 1 }} />
          )}
        </View>
      </View>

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
              style={[styles.option, { borderColor: colors.border, backgroundColor: phraseId === p.id ? colors.primarySoft : 'transparent' }]}
              accessibilityRole="button"
            >
              <T variant="small" weight={phraseId === p.id ? 'semibold' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>
                {p.title}
              </T>
              {phraseId === p.id ? <Icon name="check" size={14} color={colors.primary} /> : null}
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
                <View key={p.id} style={[styles.option, { borderColor: colors.border, backgroundColor: phraseId === p.id ? colors.primarySoft : 'transparent' }]}>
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
            <TextInput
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
            <TextInput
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
  metaRow: { alignItems: 'center', gap: space(4), marginTop: space(2) },
  ltrNumbers: { writingDirection: 'ltr' },
  picker: { alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3), borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: space(5) },
  row: { alignItems: 'center', gap: space(2) },
  targetPill: { minWidth: 52, height: 38, paddingHorizontal: space(3), borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  input: { height: 44, minWidth: 80, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space(3), fontFamily: 'PlexMedium', fontSize: 16, textAlign: 'center', writingDirection: 'ltr' },
  statsHead: { alignItems: 'center', gap: space(3) },
  option: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(3), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  textArea: { minHeight: 88, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space(3), marginTop: space(2), fontFamily: 'PlexRegular', fontSize: 16, textAlignVertical: 'top' },
});
