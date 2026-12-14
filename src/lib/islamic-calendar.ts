import { fromHijri, toHijri, hijriMonthName, type HijriDate } from './hijri';

/**
 * Islamic occasions (Stage 4 §6). Every date here is **calculated** from the
 * tabular Hijri calendar the app already uses: it is not an announcement, and
 * the UI must say so. Actual dates depend on local moon sighting, so the record
 * keeps a `confirmation` field that only the user can turn into `confirmed`.
 */

export type OccasionType = 'month' | 'eid' | 'day' | 'white' | 'night';

export type Occasion = {
  id: string;
  titleAr: string;
  titleEn: string;
  type: OccasionType;
  /** Always calculated in the app; never claim otherwise. */
  confirmation: 'calculated';
  noteAr: string;
  noteEn: string;
};

const OCCASIONS: { month: number; day: number; occasion: Occasion }[] = [
  {
    month: 9,
    day: 1,
    occasion: {
      id: 'ramadan-start',
      titleAr: 'بداية رمضان',
      titleEn: 'Start of Ramadan',
      type: 'month',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ بداية الشهر بتتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; the month begins with local moon sighting.',
    },
  },
  {
    month: 10,
    day: 1,
    occasion: {
      id: 'eid-fitr',
      titleAr: 'عيد الفطر',
      titleEn: 'Eid al-Fitr',
      type: 'eid',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ العيد بيتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; Eid is set by local moon sighting.',
    },
  },
  {
    month: 12,
    day: 9,
    occasion: {
      id: 'arafah',
      titleAr: 'يوم عرفة',
      titleEn: 'Day of Arafah',
      type: 'day',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب تبعًا للتقويم الهجري المحسوب.',
      noteEn: 'Calculated from the app’s Hijri calendar.',
    },
  },
  {
    month: 12,
    day: 10,
    occasion: {
      id: 'eid-adha',
      titleAr: 'عيد الأضحى',
      titleEn: 'Eid al-Adha',
      type: 'eid',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ بيتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; set by local moon sighting.',
    },
  },
  {
    month: 8,
    day: 15,
    occasion: {
      id: 'shaaban-mid',
      titleAr: 'النصف من شعبان',
      titleEn: 'Mid-Sha\'ban',
      type: 'day',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ بيتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; set by local moon sighting.',
    },
  },
  {
    month: 1,
    day: 1,
    occasion: {
      id: 'hijri-new-year',
      titleAr: 'بداية السنة الهجرية',
      titleEn: 'Start of the Hijri year',
      type: 'month',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ بداية الشهر بتتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; the month begins with local moon sighting.',
    },
  },
  {
    month: 1,
    day: 9,
    occasion: {
      id: 'tasua',
      titleAr: 'يوم تاسوعاء',
      titleEn: 'Day of Tasu\'a',
      type: 'day',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب تبعًا للتقويم الهجري المحسوب.',
      noteEn: 'Calculated from the app’s Hijri calendar.',
    },
  },
  {
    month: 10,
    day: 2,
    occasion: {
      id: 'six-shawwal',
      titleAr: 'ست من شوال',
      titleEn: 'Six days of Shawwal',
      type: 'day',
      confirmation: 'calculated',
      noteAr: 'من ٢ إلى ٧ شوال، بتحسب بالتقويم المحسوب.',
      noteEn: 'From 2 to 7 Shawwal, by the calculated calendar.',
    },
  },
  {
    month: 12,
    day: 1,
    occasion: {
      id: 'dhulhijjah-start',
      titleAr: 'أول عشر ذي الحجة',
      titleEn: 'First ten days of Dhul Hijjah',
      type: 'month',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب؛ بداية الشهر بتتحدد برؤية الهلال محليًا.',
      noteEn: 'Calculated date; the month begins with local moon sighting.',
    },
  },
  {
    month: 1,
    day: 10,
    occasion: {
      id: 'ashura',
      titleAr: 'يوم عاشوراء',
      titleEn: 'Day of Ashura',
      type: 'day',
      confirmation: 'calculated',
      noteAr: 'تاريخ محسوب تبعًا للتقويم الهجري المحسوب.',
      noteEn: 'Calculated from the app’s Hijri calendar.',
    },
  },
];

const WHITE_DAY: Occasion = {
  id: 'white-days',
  titleAr: 'الأيام البيض',
  titleEn: 'White days',
  type: 'white',
  confirmation: 'calculated',
  noteAr: 'الأيام البيض (١٣–١٥) بحسب التقويم المحسوب.',
  noteEn: 'The white days (13–15) by the calculated calendar.',
};

const LAST_TEN_NIGHT: Occasion = {
  id: 'last-ten-nights',
  titleAr: 'من العشر الأواخر',
  titleEn: 'One of the last ten nights',
  type: 'night',
  confirmation: 'calculated',
  noteAr: 'ليلة من العشر الأواخر؛ التحديد الدقيق بالرؤية المحلية.',
  noteEn: 'One of the last ten nights; the exact night depends on local sighting.',
};

/** The occasions falling on one Hijri day. */
export function occasionsOn(hijri: HijriDate): Occasion[] {
  const out: Occasion[] = [];
  for (const row of OCCASIONS) {
    if (row.month === hijri.month && row.day === hijri.day) out.push(row.occasion);
  }
  if (hijri.day === 13 || hijri.day === 14 || hijri.day === 15) out.push(WHITE_DAY);
  if (hijri.month === 9 && hijri.day >= 21 && hijri.day % 2 === 1) out.push(LAST_TEN_NIGHT);
  return out;
}

export function occasionsForDate(date: Date, hijriOffset = 0): Occasion[] {
  return occasionsOn(toHijri(date, hijriOffset));
}

export function occasionLabel(occasion: Occasion, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? occasion.titleAr : occasion.titleEn;
}

export function occasionNote(occasion: Occasion, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? occasion.noteAr : occasion.noteEn;
}

export type UpcomingOccasion = {
  occasion: Occasion;
  date: Date;
  hijri: HijriDate;
  /** Whole days from today; 0 is today, 1 is tomorrow. */
  daysAway: number;
};

/**
 * The occasions ahead, nearest first, across this Hijri year and the next one.
 * Dates come from the bundled Umm al-Qura table, so they are the calendar's own
 * dates, not estimates; the screen still says the beginning depends on sighting.
 */
export function upcomingOccasions(from: Date, limit = 10, hijriOffset = 0): UpcomingOccasion[] {
  const today = new Date(from);
  today.setHours(0, 0, 0, 0);
  const thisYear = toHijri(today, hijriOffset).year;
  const out: UpcomingOccasion[] = [];
  for (const year of [thisYear, thisYear + 1]) {
    for (const row of OCCASIONS) {
      const date = fromHijri({ year, month: row.month, day: row.day });
      if (!date) continue;
      const daysAway = Math.round((date.getTime() - today.getTime()) / 86400000);
      if (daysAway < 0) continue;
      out.push({ occasion: row.occasion, date, hijri: { year, month: row.month, day: row.day }, daysAway });
    }
  }
  return out.sort((a, b) => a.daysAway - b.daysAway).slice(0, limit);
}

/** "9 رمضان 1448 هـ (محسوب)" — always carries the calculated marker. */
export function calculatedHijriLabel(date: Date, lang: 'ar' | 'en', offsetDays = 0): string {
  const h = toHijri(date, offsetDays);
  const month = hijriMonthName(h.month, lang);
  return lang === 'ar' ? `${h.day} ${month} ${h.year} هـ (محسوب)` : `${h.day} ${month} ${h.year} AH (calculated)`;
}
