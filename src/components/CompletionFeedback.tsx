import React from 'react';
import { View } from 'react-native';
import { useStore } from '../store';
import { useTheme } from '../theme/useTheme';
import { useI18n } from '../i18n';
import { T } from './Text';
import { Button, Segmented, SwitchRow } from './controls';
import { Card, SectionHeader } from './layout';
import { space } from '../theme';
import { useFeedbackSounds } from '../hooks/useFeedbackSounds';
import { COMPLETION_SOUNDS, COMPLETION_VIBES, completionFeedback, withCompletionToggle } from '../lib/tasbeeh';
import { buzzDone } from '../lib/feedback';
import type { TasbeehCompletionSound, TasbeehCompletionVibe } from '../types';

/**
 * The count-complete alert, in one place.
 *
 * Both counters (the tasbeeh screen and the adhkar reader) render this same
 * block and write the same three settings, so a choice made in either sheet
 * applies everywhere: two switches that are independent of each other, a
 * vibration pattern, a bundled tone, and a preview.
 */
export function CompletionFeedback() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const playSound = useFeedbackSounds();
  const feedback = completionFeedback(settings);

  const preview = () => {
    if (feedback.vibrate) buzzDone(feedback.vibe);
    if (feedback.sound) playSound(feedback.soundId).catch(() => {});
  };

  return (
    <View style={{ gap: space(3) }}>
      <SectionHeader title={t('tasbeeh.completionSection')} />
      <Card>
        <SwitchRow
          label={t('tasbeeh.completionVibe')}
          sub={t('tasbeeh.completionVibeSub')}
          value={feedback.vibrate}
          onValueChange={(v) =>
            updateSettings({ tasbeehCompletion: withCompletionToggle(settings.tasbeehCompletion ?? 'both', { vibrate: v }) }).catch(() => {})
          }
        />
        {feedback.vibrate ? (
          <View style={{ marginTop: space(2) }}>
            <Segmented<TasbeehCompletionVibe>
              options={COMPLETION_VIBES.map((v) => ({ key: v, label: t(`tasbeeh.vibe.${v}`) }))}
              value={feedback.vibe}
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
          value={feedback.sound}
          onValueChange={(v) =>
            updateSettings({ tasbeehCompletion: withCompletionToggle(settings.tasbeehCompletion ?? 'both', { sound: v }) }).catch(() => {})
          }
        />
        {feedback.sound ? (
          <View style={{ marginTop: space(2) }}>
            <Segmented<TasbeehCompletionSound>
              options={COMPLETION_SOUNDS.map((s) => ({ key: s, label: t(`tasbeeh.sound.${s}`) }))}
              value={feedback.soundId}
              onChange={(s) => {
                updateSettings({ tasbeehCompletionSound: s }).catch(() => {});
                playSound(s).catch(() => {});
              }}
            />
          </View>
        ) : null}
        <Button
          label={t('tasbeeh.tryFeedback')}
          icon="bell"
          variant="secondary"
          onPress={preview}
          style={{ marginTop: space(3) }}
        />
        <T variant="tiny" color={colors.textFaint} style={{ marginTop: space(2) }}>
          {t('tasbeeh.completionShared')}
        </T>
      </Card>
    </View>
  );
}
