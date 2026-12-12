/** When an automatic sync pass is worth attempting (Stage 6 Phase D). Pure, so it is tested. */
export const AUTO_SYNC_MIN_GAP_MS = 15 * 60 * 1000;

export function shouldAutoSync(lastSyncAt: string | null, now: number, minGapMs = AUTO_SYNC_MIN_GAP_MS): boolean {
  const last = lastSyncAt ? Date.parse(lastSyncAt) : NaN;
  if (!Number.isFinite(last)) return true;
  return now - last >= minGapMs;
}
