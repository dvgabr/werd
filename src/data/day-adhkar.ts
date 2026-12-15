import type { IconName } from '../components/Icon';
import { hisnChapter, type HisnChapter } from './hisn';

/**
 * The adhkar a Muslim says through an ordinary day, grouped in the order they
 * come up. Each item points at one or more of the bundled Hisn al-Muslim
 * chapters, so reading from here moves the same counters as the chapter and
 * group screens.
 */
export type DayAdhkarItem = {
  /** Stable slug, used as the `/adhkar/day/[id]` route parameter. */
  id: string;
  titleAr: string;
  titleEn: string;
  icon: IconName;
  /** Bundled Hisn chapter ids, read together on the item's screen. */
  chapters: string[];
  /** Post-prayer adhkar depend on which prayer was just prayed. */
  prayerSelector?: boolean;
};

export type DayAdhkarSection = {
  id: string;
  titleAr: string;
  titleEn: string;
  items: DayAdhkarItem[];
};

export const DAY_ADHKAR_SECTIONS: DayAdhkarSection[] = [
  {
    id: 'waking',
    titleAr: 'أولاً: أذكار الاستيقاظ وبداية اليوم',
    titleEn: 'First: Waking and starting the day',
    items: [
      { id: 'wake-up', titleAr: 'أذكار الاستيقاظ من النوم', titleEn: 'Waking up', icon: 'sunrise', chapters: ['hisn-1'] },
      { id: 'morning', titleAr: 'أذكار الصباح', titleEn: 'Morning adhkar', icon: 'sun', chapters: ['hisn-27'] },
      {
        id: 'toilet',
        titleAr: 'أذكار دخول الخلاء والخروج منه',
        titleEn: 'Entering and leaving the toilet',
        icon: 'toilet',
        chapters: ['hisn-6', 'hisn-7'],
      },
      { id: 'wudu', titleAr: 'أذكار الوضوء', titleEn: 'Ablution (wudu)', icon: 'droplet', chapters: ['hisn-8', 'hisn-9'] },
      {
        id: 'clothes',
        titleAr: 'أذكار لبس الثوب وخلعه',
        titleEn: 'Wearing and removing clothes',
        icon: 'shirt',
        chapters: ['hisn-2', 'hisn-3', 'hisn-4', 'hisn-5'],
      },
    ],
  },
  {
    id: 'leaving',
    titleAr: 'ثانياً: أذكار الخروج والتنقل',
    titleEn: 'Second: Leaving and travelling',
    items: [
      { id: 'leave-home', titleAr: 'أذكار الخروج من المنزل', titleEn: 'Leaving the home', icon: 'door', chapters: ['hisn-10'] },
      {
        id: 'riding',
        titleAr: 'أذكار ركوب الدابة أو السيارة',
        titleEn: 'Riding a mount or vehicle',
        icon: 'car',
        chapters: ['hisn-96'],
      },
      { id: 'to-mosque', titleAr: 'أذكار الذهاب إلى المسجد', titleEn: 'Going to the mosque', icon: 'walk', chapters: ['hisn-12'] },
      { id: 'enter-mosque', titleAr: 'أذكار دخول المسجد', titleEn: 'Entering the mosque', icon: 'mosque', chapters: ['hisn-13'] },
      { id: 'leave-mosque', titleAr: 'أذكار الخروج من المسجد', titleEn: 'Leaving the mosque', icon: 'mosque', chapters: ['hisn-14'] },
    ],
  },
  {
    id: 'prayer',
    titleAr: 'ثالثاً: أذكار الصلاة',
    titleEn: 'Third: Prayer',
    items: [
      { id: 'adhan', titleAr: 'أذكار الأذان', titleEn: 'Adhan', icon: 'bell', chapters: ['hisn-15'] },
      {
        id: 'opening-prayer',
        titleAr: 'دعاء استفتاح الصلاة',
        titleEn: 'Opening supplication of prayer',
        icon: 'prayer',
        chapters: ['hisn-16'],
      },
      {
        id: 'ruku-sujud',
        titleAr: 'أذكار الركوع والسجود والرفع منهما',
        titleEn: 'Bowing, prostrating and rising',
        icon: 'prayer',
        chapters: ['hisn-17', 'hisn-18', 'hisn-19', 'hisn-20'],
      },
      {
        id: 'tashahhud',
        titleAr: 'أذكار التشهد والدعاء قبل السلام',
        titleEn: 'Tashahhud and supplication before salam',
        icon: 'dua',
        chapters: ['hisn-22', 'hisn-23', 'hisn-24'],
      },
      {
        id: 'after-prayer',
        titleAr: 'أذكار ما بعد الصلاة',
        titleEn: 'After-prayer adhkar',
        icon: 'beads',
        chapters: ['hisn-25'],
        prayerSelector: true,
      },
    ],
  },
  {
    id: 'daily-life',
    titleAr: 'رابعاً: أذكار الحياة اليومية',
    titleEn: 'Fourth: Daily life',
    items: [
      { id: 'enter-home', titleAr: 'أذكار دخول المنزل', titleEn: 'Entering the home', icon: 'home', chapters: ['hisn-11'] },
      {
        id: 'before-food',
        titleAr: 'أذكار قبل الطعام والشراب',
        titleEn: 'Before eating and drinking',
        icon: 'utensils',
        chapters: ['hisn-70'],
      },
      {
        id: 'after-food',
        titleAr: 'أذكار بعد الطعام والشراب',
        titleEn: 'After eating and drinking',
        icon: 'utensils',
        chapters: ['hisn-71'],
      },
    ],
  },
  {
    id: 'evening-sleep',
    titleAr: 'خامساً: أذكار المساء والنوم',
    titleEn: 'Fifth: Evening and sleep',
    items: [
      { id: 'evening', titleAr: 'أذكار المساء', titleEn: 'Evening adhkar', icon: 'moon', chapters: ['hisn-28'] },
      { id: 'sleep', titleAr: 'أذكار النوم', titleEn: 'Sleep adhkar', icon: 'bed', chapters: ['hisn-29'] },
      {
        id: 'night-waking',
        titleAr: 'أذكار الاستيقاظ أثناء الليل',
        titleEn: 'Waking during the night',
        icon: 'night',
        chapters: ['hisn-30'],
      },
    ],
  },
];

export const DAY_ADHKAR_ITEMS: DayAdhkarItem[] = DAY_ADHKAR_SECTIONS.flatMap((section) => section.items);

export function dayAdhkarItem(id: string | undefined): DayAdhkarItem | undefined {
  return id ? DAY_ADHKAR_ITEMS.find((item) => item.id === id) : undefined;
}

export function dayAdhkarChapters(id: string | undefined): HisnChapter[] {
  const item = dayAdhkarItem(id);
  if (!item) return [];
  return item.chapters
    .map((chapterId) => hisnChapter(chapterId))
    .filter((chapter): chapter is HisnChapter => Boolean(chapter));
}
