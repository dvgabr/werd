import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useI18n } from '../../src/i18n';
import { HisnReader } from '../../src/features/adhkar/HisnReader';
import { hisnGroupChapters } from '../../src/data/hisn';

const LABELS: Record<string, string> = {
  morning: 'adhkar.morning',
  evening: 'adhkar.evening',
  after: 'adhkar.after',
  sleep: 'adhkar.sleepWaking',
  waking: 'adhkar.waking',
  home: 'adhkar.home',
  mosque: 'adhkar.mosque',
  general: 'adhkar.general',
};

/**
 * A group is a curated view over the same Hisn al-Muslim chapters the "all
 * adhkar" screen reads, so counts and progress stay in sync between the two.
 */
export default function AdhkarGroupScreen() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const { t } = useI18n();
  const chapters = hisnGroupChapters(group);

  return (
    <HisnReader
      title={t(LABELS[group ?? 'morning'] ?? 'adhkar.title')}
      subtitle={t('adhkar.hisnBook')}
      chapters={chapters}
      emptyMessage={t('adhkar.groupEmpty')}
      prayerSelector={group === 'after'}
    />
  );
}
