import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import bundledMuyassar from '../data/tafsir-muyassar.json';
import { tafsirSurahFile, tafsirSurahUrls } from '../data/tafsir-sources';

/**
 * One surah of one tafsir, keyed by ayah number.
 *
 * The dataset is large (around 115 MB for all eight books), so only the default
 * Muyassar tafsir is shipped inside the app. Any other source is downloaded
 * once per surah from the dataset's GitHub CDN and then kept in the document
 * directory, which makes it available offline on later openings.
 */
export type TafsirSurahData = {
  surah: number;
  sourceName: string;
  ayahs: Record<string, string>;
};

type RawTafsirSurah = {
  surah?: number;
  tafsir?: string;
  ayahs?: unknown;
};

const BUNDLED = bundledMuyassar as Record<string, Record<string, string>>;
const FETCH_TIMEOUT_MS = 20_000;
const memory = new Map<string, TafsirSurahData>();
const pending = new Map<string, Promise<TafsirSurahData>>();

function cacheKey(sourceId: string, surah: number): string {
  return `${sourceId}:${surah}`;
}

function normalize(raw: RawTafsirSurah, surah: number): TafsirSurahData {
  const ayahs: Record<string, string> = {};
  if (raw.ayahs && typeof raw.ayahs === 'object') {
    for (const [key, value] of Object.entries(raw.ayahs as Record<string, unknown>)) {
      if (typeof value === 'string' && value.trim()) ayahs[key] = value;
    }
  }
  return {
    surah,
    sourceName: typeof raw.tafsir === 'string' ? raw.tafsir : '',
    ayahs,
  };
}

async function fetchJson(url: string): Promise<RawTafsirSurah> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as RawTafsirSurah;
  } finally {
    clearTimeout(timer);
  }
}

/** Web has no document directory; there the memory cache is the cache. */
function cacheDirectory(sourceId: string): string | null {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}tafsir/${sourceId}`;
}

async function readCached(sourceId: string, surah: number): Promise<RawTafsirSurah | null> {
  const dir = cacheDirectory(sourceId);
  if (!dir) return null;
  try {
    const file = `${dir}/${tafsirSurahFile(surah)}`;
    const info = await FileSystem.getInfoAsync(file);
    if (!info.exists) return null;
    return JSON.parse(await FileSystem.readAsStringAsync(file)) as RawTafsirSurah;
  } catch {
    // A corrupted cache file is ignored and downloaded again.
    return null;
  }
}

async function writeCached(sourceId: string, surah: number, raw: RawTafsirSurah): Promise<void> {
  const dir = cacheDirectory(sourceId);
  if (!dir) return;
  try {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    await FileSystem.writeAsStringAsync(
      `${dir}/${tafsirSurahFile(surah)}`,
      JSON.stringify(raw),
      { encoding: FileSystem.EncodingType.UTF8 },
    );
  } catch {
    // Caching is an optimisation: a failed write must not fail the read.
  }
}

function bundledSurah(surah: number): RawTafsirSurah | null {
  const ayahs = BUNDLED[String(surah)];
  if (!ayahs) return null;
  return { surah, tafsir: 'التفسير الميسر', ayahs };
}

async function download(sourceId: string, surah: number): Promise<RawTafsirSurah> {
  let lastError: unknown;
  for (const url of tafsirSurahUrls(sourceId, surah)) {
    try {
      const raw = await fetchJson(url);
      if (!raw.ayahs || Object.keys(raw.ayahs).length === 0) {
        throw new Error('empty tafsir file');
      }
      return raw;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('tafsir download failed');
}

export function loadTafsirSurah(sourceId: string, surah: number): Promise<TafsirSurahData> {
  const key = cacheKey(sourceId, surah);
  const cached = memory.get(key);
  if (cached) return Promise.resolve(cached);

  const running = pending.get(key);
  if (running) return running;

  const task = (async () => {
    let raw = sourceId === 'muyassar' ? bundledSurah(surah) : null;
    if (!raw) raw = await readCached(sourceId, surah);
    if (!raw) {
      raw = await download(sourceId, surah);
      await writeCached(sourceId, surah, raw);
    }
    const data = normalize(raw, surah);
    memory.set(key, data);
    return data;
  })().finally(() => pending.delete(key));

  pending.set(key, task);
  return task;
}

/** True while another screen already has this surah in memory. */
export function isTafsirSurahLoaded(sourceId: string, surah: number): boolean {
  return memory.has(cacheKey(sourceId, surah));
}
