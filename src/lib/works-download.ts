import {
  downloadTafsirSource,
  getTafsirDownloadState,
  subscribeTafsirDownload,
  tafsirCachedSurahCount,
  TAFSIR_SURAH_COUNT,
} from './tafsir-data';
import {
  resolveWorksPhase,
  type WorksDownloadState,
} from './works-download-state';

/**
 * The works the app used to ship inside the bundle, fetched once in the
 * background so the reader still works offline afterwards.
 *
 * Muyassar is the default tafsir and the only text large enough to matter (2.5
 * MB), so it is the one prefetched. A fresh install starts this after the store
 * is ready; it is plain `fetch` per surah, not a native background task, so it
 * runs while the app is open and stops when the app is closed. Whatever it did
 * not reach is downloaded when that surah is first opened.
 */
export const WORKS_SOURCE_ID = 'muyassar';

let state: WorksDownloadState = {
  phase: 'idle',
  done: 0,
  total: TAFSIR_SURAH_COUNT,
};
const listeners = new Set<() => void>();
let running: Promise<void> | null = null;

function publish(next: WorksDownloadState): void {
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeWorksDownload(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getWorksDownloadState(): WorksDownloadState {
  return state;
}

async function run(): Promise<void> {
  const cached = await tafsirCachedSurahCount(WORKS_SOURCE_ID).catch(() => 0);
  if (cached >= TAFSIR_SURAH_COUNT) {
    publish({ phase: 'done', done: cached, total: TAFSIR_SURAH_COUNT });
    return;
  }

  publish({ phase: 'downloading', done: cached, total: TAFSIR_SURAH_COUNT });
  let failed = 0;
  const stop = subscribeTafsirDownload(() => {
    const download = getTafsirDownloadState();
    if (!download || download.sourceId !== WORKS_SOURCE_ID) return;
    failed = download.failed;
    if (download.running)
      publish({
        phase: 'downloading',
        done: download.done,
        total: download.total,
      });
  });

  try {
    await downloadTafsirSource(WORKS_SOURCE_ID);
  } catch {
    // A thrown run is a failed run: the phase below says so and offers a retry.
    failed = Math.max(failed, 1);
  } finally {
    stop();
  }

  const after = await tafsirCachedSurahCount(WORKS_SOURCE_ID).catch(
    () => cached,
  );
  publish({
    phase: resolveWorksPhase({
      running: false,
      cached: after,
      total: TAFSIR_SURAH_COUNT,
      failed,
    }),
    done: after,
    total: TAFSIR_SURAH_COUNT,
  });
}

/**
 * Fetch whatever is missing. Safe to call on every launch: it returns at once
 * when the text is already on the device, and a second call while a run is in
 * flight joins that run instead of starting another.
 */
export function ensureWorksDownloaded(): Promise<void> {
  if (!running) {
    running = run().finally(() => {
      running = null;
    });
  }
  return running;
}

/** Continue after a stop or a failed connection; already-cached surahs are skipped. */
export function retryWorksDownload(): Promise<void> {
  return ensureWorksDownloaded();
}
