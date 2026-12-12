import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useI18n } from '../../../src/i18n';
import { HisnReader } from '../../../src/features/adhkar/HisnReader';
import { hisnChapter } from '../../../src/data/hisn';

export default function HisnChapterScreen() {
  const { chapter: chapterId } = useLocalSearchParams<{ chapter: string }>();
  const { t } = useI18n();
  const chapter = hisnChapter(chapterId);

  return (
    <HisnReader
      title={chapter?.title ?? t('adhkar.allTitle')}
      subtitle={
        chapter
          ? `${t('adhkar.hisnEntries').replace('{count}', String(chapter.entries.length))} · ${t('adhkar.hisnBook')}`
          : undefined
      }
      chapters={chapter ? [chapter] : []}
      emptyMessage={t('adhkar.chapterMissing')}
    />
  );
}
