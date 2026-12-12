/**
 * Detects that the device changed timezone (Stage 6 §4, §9).
 *
 * Prayer times, quiet hours and reminder times are all local, so a traveller's
 * reminders must be recomputed for the new zone instead of staying on the old
 * one until something else happens to reschedule them.
 */
export function currentOffsetMinutes(now: Date = new Date()): number {
  return -now.getTimezoneOffset();
}

export function timezoneChanged(stored: number | null, current: number): boolean {
  return stored !== null && stored !== current;
}
