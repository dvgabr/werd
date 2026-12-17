/**
 * The state of the first-launch prefetch of the works the app used to bundle.
 *
 * It is kept pure so the decisions can be tested without a device: the runtime
 * wrapper in `works-download.ts` owns the network and the filesystem and only
 * asks this module what phase the numbers add up to.
 */
export type WorksPhase =
  'idle' | 'downloading' | 'done' | 'needs-connection' | 'interrupted';

export type WorksDownloadState = {
  phase: WorksPhase;
  /** Surahs of the prefetched tafsir that are already on the device. */
  done: number;
  total: number;
};

/**
 * What the numbers mean:
 * - nothing cached and nothing failed yet: nothing has been tried (`idle`);
 * - a run in flight: `downloading`;
 * - every surah cached: `done`;
 * - nothing cached but something failed: the network is the missing piece, so
 *   `needs-connection` and the offer is a retry, not a partial resume;
 * - some cached and some failed: `interrupted`, and the retry resumes.
 */
export function resolveWorksPhase(input: {
  running: boolean;
  cached: number;
  total: number;
  failed: number;
}): WorksPhase {
  if (input.running) return 'downloading';
  if (input.total > 0 && input.cached >= input.total) return 'done';
  if (input.failed > 0)
    return input.cached > 0 ? 'interrupted' : 'needs-connection';
  return input.cached > 0 ? 'interrupted' : 'idle';
}
