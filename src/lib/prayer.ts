import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes, SunnahTimes } from 'adhan';
import type { HighLat, Madhab, MethodKey, PrayerKey } from '../types';

export const PRAYER_KEYS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const METHODS: { key: MethodKey; labelKey: string }[] = [
  { key: 'egyptian', labelKey: 'settings.method.egyptian' },
  { key: 'mwl', labelKey: 'settings.method.mwl' },
  { key: 'ummAlQura', labelKey: 'settings.method.ummAlQura' },
  { key: 'dubai', labelKey: 'settings.method.dubai' },
  { key: 'moonsighting', labelKey: 'settings.method.moonsighting' },
  { key: 'isna', labelKey: 'settings.method.isna' },
  { key: 'kuwait', labelKey: 'settings.method.kuwait' },
  { key: 'qatar', labelKey: 'settings.method.qatar' },
  { key: 'singapore', labelKey: 'settings.method.singapore' },
  { key: 'turkey', labelKey: 'settings.method.turkey' },
  { key: 'tehran', labelKey: 'settings.method.tehran' },
];

function methodFor(key: MethodKey) {
  switch (key) {
    case 'mwl':
      return CalculationMethod.MuslimWorldLeague();
    case 'ummAlQura':
      return CalculationMethod.UmmAlQura();
    case 'dubai':
      return CalculationMethod.Dubai();
    case 'moonsighting':
      return CalculationMethod.MoonsightingCommittee();
    case 'isna':
      return CalculationMethod.NorthAmerica();
    case 'kuwait':
      return CalculationMethod.Kuwait();
    case 'qatar':
      return CalculationMethod.Qatar();
    case 'singapore':
      return CalculationMethod.Singapore();
    case 'turkey':
      return CalculationMethod.Turkey();
    case 'tehran':
      return CalculationMethod.Tehran();
    case 'egyptian':
    default:
      return CalculationMethod.Egyptian();
  }
}

export type PrayerConfig = {
  lat: number;
  lon: number;
  method: MethodKey;
  madhab: Madhab;
  highLat: HighLat;
};

export type PrayerSchedule = Record<PrayerKey | 'sunrise', Date>;

export function scheduleFor(date: Date, cfg: PrayerConfig): PrayerSchedule {
  const coords = new Coordinates(cfg.lat, cfg.lon);
  const params = methodFor(cfg.method);
  params.madhab = cfg.madhab;
  if (cfg.highLat !== 'none') {
    const rule =
      cfg.highLat === 'middleOfNight'
        ? HighLatitudeRule.MiddleOfTheNight
        : cfg.highLat === 'seventhOfNight'
          ? HighLatitudeRule.SeventhOfTheNight
          : HighLatitudeRule.TwilightAngle;
    params.highLatitudeRule = rule;
  }
  const t = new PrayerTimes(coords, date, params);
  return {
    fajr: t.fajr,
    sunrise: t.sunrise,
    dhuhr: t.dhuhr,
    asr: t.asr,
    maghrib: t.maghrib,
    isha: t.isha,
  };
}

export function nextPrayer(cfg: PrayerConfig, now: Date = new Date()): { key: PrayerKey; at: Date } {
  const today = scheduleFor(now, cfg);
  for (const key of PRAYER_KEYS) {
    if (today[key].getTime() > now.getTime()) return { key, at: today[key] };
  }
  const tomorrow = scheduleFor(new Date(now.getTime() + 86400000), cfg);
  return { key: 'fajr', at: tomorrow.fajr };
}

export function currentPrayer(cfg: PrayerConfig, now: Date = new Date()): PrayerKey | null {
  const today = scheduleFor(now, cfg);
  let current: PrayerKey | null = null;
  for (const key of PRAYER_KEYS) {
    if (today[key].getTime() <= now.getTime()) current = key;
  }
  // Fajr's window ends at sunrise, so between sunrise and Dhuhr no prayer is current.
  if (current === 'fajr' && now.getTime() >= today.sunrise.getTime()) return null;
  return current;
}

/**
 * The prayer whose time most recently began today: the one a person has just
 * prayed. Before Fajr it is yesterday's Isha.
 */
export function lastPrayerKey(cfg: PrayerConfig, now: Date = new Date()): PrayerKey {
  const today = scheduleFor(now, cfg);
  let key: PrayerKey | null = null;
  for (const prayer of PRAYER_KEYS) {
    if (today[prayer].getTime() <= now.getTime()) key = prayer;
  }
  return key ?? 'isha';
}

/** When the current prayer's window ends: sunrise for Fajr, the next prayer otherwise. */
export function currentPrayerEnd(cfg: PrayerConfig, now: Date = new Date()): Date | null {
  const current = currentPrayer(cfg, now);
  if (!current) return null;
  const today = scheduleFor(now, cfg);
  if (current === 'fajr') return today.sunrise;
  const next = PRAYER_KEYS[PRAYER_KEYS.indexOf(current) + 1];
  if (next) return today[next];
  const tomorrow = scheduleFor(new Date(now.getTime() + 86400000), cfg);
  return tomorrow.fajr;
}

export function nightTimes(date: Date, cfg: PrayerConfig) {
  const coords = new Coordinates(cfg.lat, cfg.lon);
  const params = methodFor(cfg.method);
  params.madhab = cfg.madhab;
  const t = new PrayerTimes(coords, date, params);
  const s = new SunnahTimes(t);
  return { midnight: s.middleOfTheNight, lastThird: s.lastThirdOfTheNight };
}

/** On-time window: from the adhan until the next prayer begins. */
export function isOnTime(prayer: PrayerKey, at: Date, date: Date, cfg: PrayerConfig): boolean {
  const sched = scheduleFor(date, cfg);
  const start = sched[prayer].getTime();
  const idx = PRAYER_KEYS.indexOf(prayer);
  const end =
    idx < PRAYER_KEYS.length - 1
      ? sched[PRAYER_KEYS[idx + 1]].getTime()
      : new Date(sched.isha.getTime() + 6 * 3600000).getTime();
  return at.getTime() >= start - 10 * 60000 && at.getTime() <= end;
}
