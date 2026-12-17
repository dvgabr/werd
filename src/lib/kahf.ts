import { scheduleFor, type PrayerConfig } from './prayer';

/** Surat Al-Kahf, in the app's own surah numbering. */
export const KAHF_SURAH = 18;

/**
 * The time of Surat Al-Kahf: «ليلة الجمعة» opens at Thursday's Maghrib and
 * closes at Friday's Maghrib. Both edges come from the app's own prayer times
 * for his location and method, so moving city or changing the calculation moves
 * the card with it instead of a fixed clock. Any other day is false.
 */
export type KahfPhase = 'thursdayNight' | 'friday';

export function kahfPhase(cfg: PrayerConfig, now: Date = new Date()): KahfPhase | null {
  const day = now.getDay(); // 0 = Sunday … 4 = Thursday, 5 = Friday
  if (day !== 4 && day !== 5) return null;
  const maghrib = scheduleFor(now, cfg).maghrib.getTime();
  if (day === 4) return now.getTime() >= maghrib ? 'thursdayNight' : null;
  return now.getTime() < maghrib ? 'friday' : null;
}

export function isKahfTime(cfg: PrayerConfig, now: Date = new Date()): boolean {
  return kahfPhase(cfg, now) !== null;
}
