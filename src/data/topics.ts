import raw from '../data/topics.json';
import { arabicIncludes } from '../lib/arabic';

/**
 * The topical division of the Quran: every ayah belongs to one of 1,231 topics,
 * and every topic carries a family colour (7 in all) plus a detailed category
 * colour (21 in all). The text is kept exactly as the source book printed it.
 */
export type TopicMoreCategory = { family: string; category: string };

export type TopicAyahCategory = {
  ayahs: number[];
  family: string;
  family_color: string;
  category: string;
  category_color: string;
};

export type Topic = {
  id: string;
  from: number;
  to: number;
  /** Present when the printed range is not contiguous, e.g. 51, 52, 54. */
  ayahs?: number[];
  topic: string;
  family: string;
  family_color: string;
  category: string;
  category_color: string;
  more_categories?: TopicMoreCategory[];
  ayah_categories?: TopicAyahCategory[];
  /** The topic is a sub-topic inside this wider printed range. */
  parent_range?: [number, number];
  pages?: number[];
  occurrences?: unknown[];
  main_occurrence?: number;
  note?: string;
};

export type TopicSurah = {
  number: number;
  name: string;
  ayah_count: number;
  topics: Topic[];
};

export type TopicFamily = {
  family: string;
  family_color: string;
  categories: { category: string; category_color: string }[];
};

export type TopicsSource = {
  book: string;
  publisher: string;
  scientific_material?: string;
  review?: string;
  note?: string;
};

type TopicsFile = {
  title: string;
  source: TopicsSource;
  status: string;
  ayah_numbering: string;
  fields: Record<string, string>;
  families: TopicFamily[];
  surahs: TopicSurah[];
};

const DATA = raw as unknown as TopicsFile;

export const TOPIC_SURAHS = DATA.surahs;
export const TOPIC_FAMILIES = DATA.families;
export const TOPIC_SOURCE = DATA.source;
export const TOPIC_TITLE = DATA.title;
export const TOPIC_COUNT = DATA.surahs.reduce((sum, surah) => sum + surah.topics.length, 0);
export const TOPIC_AYAH_COUNT = DATA.surahs.reduce((sum, surah) => sum + surah.ayah_count, 0);

const SURAH_BY_NUMBER = new Map(DATA.surahs.map((surah) => [surah.number, surah]));
const TOPIC_BY_ID = new Map(
  DATA.surahs.flatMap((surah) => surah.topics.map((topic) => [topic.id, { surah, topic }] as const)),
);

export function topicSurah(number: number): TopicSurah | null {
  return SURAH_BY_NUMBER.get(number) ?? null;
}

export function topicById(id: string): { surah: TopicSurah; topic: Topic } | null {
  return TOPIC_BY_ID.get(id) ?? null;
}

/** The exact ayat the topic covers, sorted; `ayahs` wins over the printed range. */
export function topicAyahNumbers(topic: Topic): number[] {
  if (topic.ayahs?.length) return [...topic.ayahs].sort((a, b) => a - b);
  const out: number[] = [];
  for (let ayah = topic.from; ayah <= topic.to; ayah += 1) out.push(ayah);
  return out;
}

export function topicIncludesAyah(topic: Topic, ayah: number): boolean {
  if (topic.ayahs?.length) return topic.ayahs.includes(ayah);
  return ayah >= topic.from && ayah <= topic.to;
}

/**
 * The topic that owns an ayah. A sub-topic (`parent_range`) wins over its wider
 * parent, and when ranges still overlap the narrower one is used.
 */
export function topicAtAyah(surahNumber: number, ayah: number): Topic | null {
  const surah = topicSurah(surahNumber);
  if (!surah) return null;
  const candidates = surah.topics.filter((topic) => topicIncludesAyah(topic, ayah));
  return (
    candidates.find((topic) => topic.parent_range) ??
    [...candidates].sort((a, b) => a.to - a.from - (b.to - b.from))[0] ??
    null
  );
}

/** A human range label: `6–7`, or `51, 52, 54` for a non-contiguous topic. */
export function topicRangeLabel(topic: Topic): string {
  const numbers = topicAyahNumbers(topic);
  if (numbers.length === 0) return '';
  const contiguous = numbers.every((ayah, index) => index === 0 || ayah === numbers[index - 1] + 1);
  if (contiguous && numbers.length > 1) return `${numbers[0]}–${numbers[numbers.length - 1]}`;
  return numbers.join(', ');
}

export function topicColor(topic: Topic, mode: 'family' | 'category'): string {
  return mode === 'category' ? topic.category_color : topic.family_color;
}

/** A single-ayah category printed inside a topic, when the book gives one. */
export function ayahCategory(topic: Topic, ayah: number): TopicAyahCategory | null {
  return topic.ayah_categories?.find((entry) => entry.ayahs.includes(ayah)) ?? null;
}

export type TopicMatch = { surah: TopicSurah; topic: Topic };

export type TopicFilter = {
  family?: string | null;
  category?: string | null;
};

/** True when the topic sits in the chosen family and category. */
export function topicMatchesFilter(topic: Topic, filter: TopicFilter): boolean {
  const { family, category } = filter;
  const extra = topic.more_categories ?? [];
  if (family && ![topic.family, ...extra.map((entry) => entry.family)].includes(family)) return false;
  if (category && ![topic.category, ...extra.map((entry) => entry.category)].includes(category)) return false;
  return true;
}

/**
 * Topics in one family/category, narrowed by the same text search the search box
 * uses. `limit` caps the result set; omit it to list every match.
 */
export function filterTopics({
  query = '',
  family,
  category,
  limit,
}: TopicFilter & { query?: string; limit?: number }): TopicMatch[] {
  const q = query.trim();
  const max = limit && limit > 0 ? limit : Number.POSITIVE_INFINITY;
  const out: TopicMatch[] = [];
  for (const surah of DATA.surahs) {
    for (const topic of surah.topics) {
      if (!topicMatchesFilter(topic, { family, category })) continue;
      if (
        q &&
        !(
          arabicIncludes(topic.topic, q) ||
          arabicIncludes(topic.category, q) ||
          arabicIncludes(topic.family, q) ||
          arabicIncludes(surah.name, q) ||
          topic.id === q
        )
      ) {
        continue;
      }
      out.push({ surah, topic });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Search topic text, classification and surah name, ignoring Arabic diacritics. */
export function searchTopics(query: string, limit = 60): TopicMatch[] {
  if (!query.trim()) return [];
  return filterTopics({ query, limit });
}

/**
 * How many topics each family/category holds. Secondary categories printed
 * inside a topic count for every family they mention, matching the filter.
 */
function countTopics(key: 'family' | 'category'): Map<string, number> {
  const counts = new Map<string, number>();
  for (const surah of DATA.surahs) {
    for (const topic of surah.topics) {
      const values = new Set(
        [topic[key], ...(topic.more_categories ?? []).map((entry) => entry[key])].filter(
          (value): value is string => typeof value === 'string' && value.length > 0,
        ),
      );
      for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

export const TOPIC_FAMILY_COUNTS = countTopics('family');
export const TOPIC_CATEGORY_COUNTS = countTopics('category');
