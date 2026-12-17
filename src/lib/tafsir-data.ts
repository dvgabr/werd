import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tafsirSurahFile, tafsirSurahUrls } from '../data/tafsir-sources';

/**
 * One surah of one tafsir, keyed by ayah number.
 *
 * The dataset is large (around 115 MB for all eight books), so no tafsir ships
 * inside the app any more. Every source, Muyassar included, is downloaded once
 * per surah from the dataset's pinned CDN and then kept in the document
 * directory, which makes it available offline on later openings. The default
 * Muyassar surahs are prefetched in the background at first launch, so a reader
 * who never waits on a download still reads offline.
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

const FETCH_TIMEOUT_MS = 45_000;
const memory = new Map<string, TafsirSurahData>();
const pending = new Map<string, Promise<TafsirSurahData>>();

/** The eight tafsirs cover the same 114 surahs. */
export const TAFSIR_SURAH_COUNT = 114;
const DOWNLOAD_CONCURRENCY = 3;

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

/**
 * Web has no document directory, so a surah cached on one screen is invisible to
 * the next one. AsyncStorage is the store every screen shares, so the cached
 * surahs are also listed and kept there; on a phone the files are the cache and
 * none of this runs.
 */
const cachedKey = (sourceId: string) => `tafsir.cached.v1.${sourceId}`;
const surahKey = (sourceId: string, surah: number) => `tafsir.surah.v1.${sourceId}.${surah}`;

async function sharedSurahs(sourceId: string): Promise<number[]> {
  if (cacheDirectory(sourceId)) return [];
  try {
    const stored = await AsyncStorage.getItem(cachedKey(sourceId));
    const list = stored ? (JSON.parse(stored) as unknown) : [];
    return Array.isArray(list) ? list.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

async function rememberSharedSurah(sourceId: string, surah: number, raw: RawTafsirSurah): Promise<void> {
  if (cacheDirectory(sourceId)) return;
  try {
    const list = await sharedSurahs(sourceId);
    if (!list.includes(surah)) {
      list.push(surah);
      await AsyncStorage.setItem(cachedKey(sourceId), JSON.stringify(list));
    }
    await AsyncStorage.setItem(surahKey(sourceId, surah), JSON.stringify(raw));
  } catch {
    // Storage can refuse; the session copy still reads.
  }
}

async function readCached(sourceId: string, surah: number): Promise<RawTafsirSurah | null> {
  const dir = cacheDirectory(sourceId);
  if (!dir) {
    try {
      const shared = await AsyncStorage.getItem(surahKey(sourceId, surah));
      return shared ? (JSON.parse(shared) as RawTafsirSurah) : null;
    } catch {
      return null;
    }
  }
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
  if (!dir) {
    await rememberSharedSurah(sourceId, surah, raw);
    return;
  }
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
    let raw = await readCached(sourceId, surah);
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

/* -------------------------- whole-source downloads -------------------------- */

export type TafsirDownloadState = {
  sourceId: string;
  done: number;
  total: number;
  running: boolean;
  /** Surahs that failed; opening one later retries the download. */
  failed: number;
};

let downloadState: TafsirDownloadState | null = null;
let activeDownload: { sourceId: string; cancelled: boolean } | null = null;
const downloadListeners = new Set<() => void>();

function publishDownload(next: TafsirDownloadState | null): void {
  downloadState = next;
  for (const listener of downloadListeners) listener();
}

/** `useSyncExternalStore` subscription for the picker and progress card. */
export function subscribeTafsirDownload(listener: () => void): () => void {
  downloadListeners.add(listener);
  return () => {
    downloadListeners.delete(listener);
  };
}

export function getTafsirDownloadState(): TafsirDownloadState | null {
  return downloadState;
}

/** Surahs already on disk, or in memory on web where there is no document dir. */
async function cachedSurahNumbers(sourceId: string): Promise<Set<number>> {
  const found = new Set<number>();
  for (const surah of await sharedSurahs(sourceId)) found.add(surah);
  for (const key of memory.keys()) {
    const [keySource, keySurah] = key.split(':');
    if (keySource === sourceId) found.add(Number(keySurah));
  }
  const dir = cacheDirectory(sourceId);
  if (dir) {
    try {
      const files = await FileSystem.readDirectoryAsync(dir);
      for (const file of files) {
        const match = /^(\d{3})\.json$/.exec(file);
        if (!match) continue;
        const surah = Number(match[1]);
        if (surah >= 1 && surah <= TAFSIR_SURAH_COUNT) found.add(surah);
      }
    } catch {
      // A missing directory simply means nothing has been downloaded yet.
    }
  }
  return found;
}

/** How many surahs of one source are available offline right now. */
export async function tafsirCachedSurahCount(sourceId: string): Promise<number> {
  return (await cachedSurahNumbers(sourceId)).size;
}

/** Write one surah to the cache without keeping the whole book in memory. */
async function ensureCached(sourceId: string, surah: number): Promise<void> {
  const key = cacheKey(sourceId, surah);
  // Web has no document directory, so the memory cache is the only cache.
  if (!cacheDirectory(sourceId)) {
    await loadTafsirSurah(sourceId, surah);
    return;
  }
  if (memory.has(key)) return;
  const running = pending.get(key);
  if (running) {
    await running;
    return;
  }
  if (await readCached(sourceId, surah)) return;
  const raw = await download(sourceId, surah);
  await writeCached(sourceId, surah, raw);
}

/**
 * Download every surah of one tafsir once. Surahs already cached are skipped, so
 * a second call resumes where a stopped one left off. The previous run is
 * cancelled when a new source is chosen.
 */
export async function downloadTafsirSource(sourceId: string): Promise<void> {
  if (activeDownload) activeDownload.cancelled = true;

  const token = { sourceId, cancelled: false };
  activeDownload = token;

  const cached = await cachedSurahNumbers(sourceId);
  const queue: number[] = [];
  for (let surah = 1; surah <= TAFSIR_SURAH_COUNT; surah += 1) {
    if (!cached.has(surah)) queue.push(surah);
  }

  let done = cached.size;
  let failed = 0;
  publishDownload({ sourceId, done, total: TAFSIR_SURAH_COUNT, running: true, failed });

  const worker = async () => {
    while (!token.cancelled && activeDownload === token) {
      const surah = queue.shift();
      if (surah === undefined) return;
      try {
        await ensureCached(sourceId, surah);
      } catch {
        // One failed surah must not stop the rest; it retries when opened.
        failed += 1;
      }
      done += 1;
      if (activeDownload === token) {
        publishDownload({ sourceId, done, total: TAFSIR_SURAH_COUNT, running: true, failed });
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, Math.max(queue.length, 1)) }, () => worker()),
  );

  if (activeDownload === token) {
    activeDownload = null;
    publishDownload({ sourceId, done, total: TAFSIR_SURAH_COUNT, running: false, failed });
  }
}

/** Stop scheduling new surahs; the in-flight batch is left to finish. */
export function cancelTafsirDownload(): void {
  if (!activeDownload) return;
  activeDownload.cancelled = true;
  activeDownload = null;
  if (downloadState?.running) publishDownload({ ...downloadState, running: false });
}

/** Remove all downloaded surahs of one tafsir. */
export async function clearTafsirSourceCache(sourceId: string): Promise<void> {
  if (activeDownload?.sourceId === sourceId) cancelTafsirDownload();
  for (const key of [...memory.keys()]) {
    if (key.startsWith(`${sourceId}:`)) memory.delete(key);
  }
  const dir = cacheDirectory(sourceId);
  if (!dir) return;
  try {
    await FileSystem.deleteAsync(dir, { idempotent: true });
  } catch {
    // Nothing to delete, or the platform refused; the next open re-downloads.
  }
  if (downloadState?.sourceId === sourceId) publishDownload(null);
}
