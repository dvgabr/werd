import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useI18n } from '../../../src/i18n';
import { HisnReader } from '../../../src/features/adhkar/HisnReader';
import { dayAdhkarChapters, dayAdhkarItem } from '../../../src/data/day-adhkar';

/**
 * One curated item from the daily adhkar sheet ("أذكار الصباح", "أذكار النوم",
 * …). It reads the same bundled Hisn chapters as the rest of the adhkar
 * screens, so progress is shared rather than counted twice.
 */
export default function DayAdhkarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useI18n();
  const item = dayAdhkarItem(id);
  const chapters = dayAdhkarChapters(id);

  return (
    <HisnReader
      title={item ? (lang === 'ar' ? item.titleAr : item.titleEn) : t('adhkar.allTitle')}
      subtitle={t('adhkar.hisnBook')}
      chapters={chapters}
      emptyMessage={t('adhkar.chapterMissing')}
      prayerSelector={item?.prayerSelector}
    />
  );
}
