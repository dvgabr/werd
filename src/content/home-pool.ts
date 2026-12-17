import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, usePathname } from 'expo-router';
import { installedHadithEditions, loadHadithEdition, subscribeHadithDownload } from '../lib/hadith-data';
import {
  subscribeTafsirDownload,
  tafsirCachedSurahCount,
  loadTafsirSurah,
  TAFSIR_SURAH_COUNT,
} from '../lib/tafsir-data';
import { TAFSIR_SOURCES } from '../data/tafsir-sources';
import { libraryItem } from '../data/library';
import { quranProvider } from './quran';
import { hadithOfEdition, pickByDay, tafsirAyahOf, type HomeHadith, type HomeTafsir } from '../lib/home-content';
import { tafsirRefId } from '../lib/tafsir';

/**
 * Today's hadith and tafsir for the Home card, read from whatever is actually
 * downloaded on the device: any installed hadith book, and any tafsir whose
 * surahs are cached. Nothing is invented when a source is missing; the card
 * simply has no text to show and the screen says so.
 */
export type HomePoolState = {
  status: 'loading' | 'ready' | 'empty';
  hadith: HomeHadith | null;
  tafsir: HomeTafsir | null;
};

const EMPTY: HomePoolState = { status: 'loading', hadith: null, tafsir: null };

async function pickHadith(dayIndex: number): Promise<HomeHadith | null> {
  const installed = await installedHadithEditions().catch(() => [] as string[]);
  const editions = [...installed].sort();
  if (editions.length === 0) return null;
  // The book rotates by day, and a book that will not load steps aside for the
  // next one instead of leaving the card empty.
  const first = pickByDay(editions, dayIndex);
  if (!first) return null;
  const start = editions.indexOf(first);
  for (let offset = 0; offset < editions.length; offset += 1) {
    const id = editions[(start + offset) % editions.length];
    const edition = await loadHadithEdition(id).catch(() => null);
    if (!edition) continue;
    const item = hadithOfEdition(edition, dayIndex, libraryItem(id)?.title ?? '');
    if (item) return item;
  }
  return null;
}

async function pickTafsir(dayIndex: number): Promise<HomeTafsir | null> {
  const downloaded: string[] = [];
  for (const source of TAFSIR_SOURCES) {
    const count = await tafsirCachedSurahCount(source.id).catch(() => 0);
    if (count > 0) downloaded.push(source.id);
  }
  if (downloaded.length === 0) return null;
  const sourceId = pickByDay(downloaded, dayIndex);
  if (!sourceId) return null;
  const source = TAFSIR_SOURCES.find((s) => s.id === sourceId);
  const where = tafsirAyahOf(dayIndex, quranProvider.surahs);
  if (!source || !where) return null;
  const surah = Math.min(Math.max(1, where.surah), TAFSIR_SURAH_COUNT);
  const data = await loadTafsirSurah(sourceId, surah).catch(() => null);
  const text = data?.ayahs[String(where.ayah)];
  if (!text) return null;
  const ayahRow = quranProvider.surah(surah)?.ayahs[where.ayah - 1];
  const ayahText = ayahRow ? String(ayahRow[0]) : '';
  return {
    id: tafsirRefId(sourceId, surah, where.ayah),
    sourceId,
    sourceName: source.nameAr,
    surah,
    ayah: where.ayah,
    ayahText,
    text,
    href: `/tafsir/surah/${surah}`,
  };
}

export async function loadHomePool(dayIndex: number): Promise<HomePoolState> {
  const [hadith, tafsir] = await Promise.all([pickHadith(dayIndex), pickTafsir(dayIndex)]);
  return { status: hadith || tafsir ? 'ready' : 'empty', hadith, tafsir };
}

/**
 * The pool for one day. It is read again whenever the screen comes back into
 * view, because a book or a tafsir downloaded in the library changes what the
 * card should show without changing the day.
 */
export function useHomePool(dayIndex: number): HomePoolState {
  const [state, setState] = useState<HomePoolState>(EMPTY);
  // Coming back to Home is the moment a book installed elsewhere should show up,
  // so the route is part of what triggers the read.
  const pathname = usePathname();

  const read = useCallback(
    (alive: () => boolean) => {
      void loadHomePool(dayIndex)
        .then((next) => {
          if (alive()) setState(next);
        })
        .catch(() => {
          if (alive()) setState({ status: 'empty', hadith: null, tafsir: null });
        });
    },
    [dayIndex],
  );

  useEffect(() => {
    let live = true;
    read(() => live);
    return () => {
      live = false;
    };
  }, [read, pathname]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      read(() => live);
      return () => {
        live = false;
      };
    }, [read]),
  );

  // A book or a tafsir finishing its download changes what the card should show
  // while the screen is already open, so the pool is read again when either
  // downloader reports a finished run.
  useEffect(() => {
    let live = true;
    const again = () => read(() => live);
    const stopHadith = subscribeHadithDownload(again);
    const stopTafsir = subscribeTafsirDownload(again);
    return () => {
      live = false;
      stopHadith();
      stopTafsir();
    };
  }, [read]);

  return state;
}
