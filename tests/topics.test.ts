import test from 'node:test';
import assert from 'node:assert/strict';
import topicsFile from '../src/data/topics.json';
import { quranProvider } from '../src/content';
import {
  TOPIC_AYAH_COUNT,
  TOPIC_CATEGORY_COUNTS,
  TOPIC_COUNT,
  TOPIC_FAMILIES,
  TOPIC_FAMILY_COUNTS,
  TOPIC_SOURCE,
  TOPIC_SURAHS,
  ayahCategory,
  filterTopics,
  searchTopics,
  topicAtAyah,
  topicAyahNumbers,
  topicById,
  topicColor,
  topicIncludesAyah,
  topicMatchesFilter,
  topicRangeLabel,
  topicSurah,
  type Topic,
} from '../src/data/topics';

const DATA = topicsFile as unknown as {
  ayah_numbering: string;
  families: { family: string; family_color: string; categories: { category: string; category_color: string }[] }[];
  surahs: { number: number; name: string; ayah_count: number; topics: Topic[] }[];
};

test('the topical division covers the whole mushaf', () => {
  assert.equal(TOPIC_SURAHS.length, 114);
  assert.equal(TOPIC_COUNT, 1231);
  assert.equal(TOPIC_AYAH_COUNT, 6236);
  assert.match(DATA.ayah_numbering, /6236/);
  assert.match(TOPIC_SOURCE.book, /التفسير الموضوعي/);

  assert.equal(quranProvider.surahs.length, TOPIC_SURAHS.length);
  for (const surah of TOPIC_SURAHS) {
    const quran = quranProvider.surah(surah.number);
    assert.ok(quran, `surah ${surah.number} exists in the mushaf`);
    assert.equal(surah.ayah_count, quran.ayahs.length, `surah ${surah.number} ayah count`);
    assert.ok(surah.topics.length > 0, `surah ${surah.number} has topics`);
  }
});

test('every ayah belongs to a topic, and sub-topics win over their parent', () => {
  for (const surah of TOPIC_SURAHS) {
    for (let ayah = 1; ayah <= surah.ayah_count; ayah += 1) {
      const owners = surah.topics.filter((topic) => topicIncludesAyah(topic, ayah));
      assert.ok(owners.length > 0, `surah ${surah.number}:${ayah} has a topic`);
      const chosen = topicAtAyah(surah.number, ayah);
      assert.ok(chosen, `surah ${surah.number}:${ayah} resolves to a topic`);
      // Parent rows may overlap a sub-topic; the sub-topic is the owner.
      if (owners.length > 1) assert.ok(chosen.parent_range, `surah ${surah.number}:${ayah} prefers the sub-topic`);
    }
  }

  assert.equal(topicAtAyah(39, 19)?.id, '039-008');
  assert.equal(topicAtAyah(47, 31)?.id, '047-007');
  assert.equal(topicAtAyah(50, 38)?.id, '050-006');
  assert.equal(topicAtAyah(2, 255)?.id, '002-097');
  assert.equal(topicAtAyah(999, 1), null);
});

test('printed ranges are non-contiguous only when the book says so', () => {
  const contiguous = topicById('024-001')!.topic;
  assert.equal(contiguous.from, 1);
  assert.equal(contiguous.to, 3);
  assert.equal(topicRangeLabel(contiguous), '1–3');
  assert.deepEqual(topicAyahNumbers(contiguous), [1, 2, 3]);
  assert.equal(topicIncludesAyah(contiguous, 2), true);
  assert.equal(topicIncludesAyah(contiguous, 4), false);

  const spread = topicById('024-014')!.topic;
  assert.deepEqual(topicAyahNumbers(spread), [51, 52, 54]);
  assert.equal(topicRangeLabel(spread), '51, 52, 54');
  assert.equal(topicIncludesAyah(spread, 53), false);

  const parent = topicById('039-008')!.topic;
  assert.equal(topicSurah(39)?.topics.includes(parent), true);
  assert.equal(topicById('nope'), null);
  assert.equal(topicSurah(999), null);
});

test('families and their colours are complete and consistent', () => {
  assert.equal(TOPIC_FAMILIES.length, 7);

  const familyColors = new Map(TOPIC_FAMILIES.map((family) => [family.family, family.family_color]));
  const categoryColors = new Set<string>();
  for (const family of TOPIC_FAMILIES) {
    for (const category of family.categories) categoryColors.add(category.category_color);
  }
  assert.equal(categoryColors.size, 21);

  const seenFamilies = new Set<string>();
  const seenCategories = new Set<string>();
  for (const surah of TOPIC_SURAHS) {
    for (const topic of surah.topics) {
      assert.equal(familyColors.get(topic.family), topic.family_color, `${topic.id} family colour`);
      assert.equal(categoryColors.has(topic.category_color), true, `${topic.id} category colour`);
      assert.match(topic.family_color, /^#[0-9A-Fa-f]{6}$/);
      assert.match(topic.category_color, /^#[0-9A-Fa-f]{6}$/);
      seenFamilies.add(topic.family);
      seenCategories.add(topic.category);
    }
  }
  assert.equal(seenFamilies.size, 7);
  assert.equal(seenCategories.size, 21);
  assert.equal(topicColor(topicById('024-001')!.topic, 'family'), topicById('024-001')!.topic.family_color);
  assert.equal(topicColor(topicById('024-001')!.topic, 'category'), topicById('024-001')!.topic.category_color);
});

test('single-ayah categories are exposed inside their topic', () => {
  const topic = topicById('050-006')!.topic;
  assert.equal(ayahCategory(topic, 38)?.category, 'آيات الله في الكون والأنفس والآفاق');
  assert.equal(ayahCategory(topic, 39)?.category, 'أوصاف النبي ﷺ وشمائله ومعجزاته ومهماته ومكانته');
  assert.equal(ayahCategory(topic, 40)?.category, 'أوصاف النبي ﷺ وشمائله ومعجزاته ومهماته ومكانته');
  assert.equal(ayahCategory(topic, 37), null);
});

test('search folds Arabic diacritics and hamza', () => {
  assert.equal(searchTopics('الإفك')[0]?.topic.id, '024-004');
  assert.equal(searchTopics('الافك')[0]?.topic.id, '024-004');
  assert.equal(searchTopics('  النور  ').length > 0, true);
  assert.equal(searchTopics('024-004')[0]?.topic.id, '024-004');
  assert.deepEqual(searchTopics(''), []);
  assert.deepEqual(searchTopics('zzzz'), []);
  assert.equal(searchTopics('آيات الأحكام', 5).length, 5);
});

test('the topic filter narrows by family and category', () => {
  const family = TOPIC_FAMILIES[0];
  assert.equal(filterTopics({}).length, TOPIC_COUNT, 'no filter lists every topic');

  const inFamily = filterTopics({ family: family.family });
  assert.ok(inFamily.length > 0);
  assert.ok(inFamily.length < TOPIC_COUNT);
  for (const match of inFamily) {
    assert.equal(topicMatchesFilter(match.topic, { family: family.family }), true, `${match.topic.id} family`);
  }

  const category = family.categories[0];
  const inCategory = filterTopics({ family: family.family, category: category.category });
  assert.ok(inCategory.length > 0);
  assert.ok(inCategory.length < inFamily.length);
  for (const match of inCategory) {
    assert.equal(topicMatchesFilter(match.topic, { family: family.family, category: category.category }), true, `${match.topic.id} category`);
    assert.equal(topicMatchesFilter(match.topic, { family: family.family }), true, `${match.topic.id} stays in the family`);
  }

  // The search box narrows the filtered set instead of replacing it.
  const searched = filterTopics({ query: 'zzz-no-match' });
  assert.deepEqual(searched, []);
  const narrowed = filterTopics({ query: category.category, family: family.family, category: category.category });
  assert.ok(narrowed.length > 0);
  assert.ok(narrowed.length <= inCategory.length);
  for (const match of narrowed) {
    assert.equal(inCategory.some((entry) => entry.topic.id === match.topic.id), true, `${match.topic.id} came from the filter`);
  }

  // A secondary category printed inside a topic still answers its filter.
  const extra = topicById('002-009')!.topic;
  assert.equal(topicMatchesFilter(extra, { category: 'الجنة وأوصافها' }), true);
  assert.equal(topicMatchesFilter(extra, { category: 'nope' }), false);
  assert.equal(topicMatchesFilter(extra, { family: extra.family }), true);
  assert.equal(topicMatchesFilter(extra, { family: 'آيات الأحكام' }), false);
  assert.equal(filterTopics({ category: 'الجنة وأوصافها' }).some((match) => match.topic.id === extra.id), true);
});

test('search and the filter agree on the shared text rules', () => {
  assert.deepEqual(searchTopics(''), []);
  assert.equal(filterTopics({ query: 'الإفك' })[0]?.topic.id, '024-004');
  assert.equal(searchTopics('الإفك', 1)[0]?.topic.id, '024-004');
  assert.equal(searchTopics('آيات الأحكام', 5).length, 5);
  const proverbs = filterTopics({ family: 'ضرب الأمثال' });
  assert.ok(proverbs.length >= 29);
  assert.equal(proverbs.every((match) => topicMatchesFilter(match.topic, { family: 'ضرب الأمثال' })), true);
});

test('family and category counts match what the filter returns', () => {
  assert.equal(TOPIC_FAMILY_COUNTS.size, TOPIC_FAMILIES.length);
  assert.equal(TOPIC_CATEGORY_COUNTS.size, 21);

  let familyTotal = 0;
  for (const family of TOPIC_FAMILIES) {
    const count = TOPIC_FAMILY_COUNTS.get(family.family) ?? 0;
    assert.equal(count, filterTopics({ family: family.family }).length, `${family.family} family count`);
    assert.ok(count > 0);
    familyTotal += count;

    for (const category of family.categories) {
      const categoryCount = TOPIC_CATEGORY_COUNTS.get(category.category) ?? 0;
      assert.ok(categoryCount > 0, `${category.category} has topics`);
      assert.equal(
        categoryCount,
        filterTopics({ category: category.category }).length,
        `${category.category} category count`,
      );
    }
  }

  // Secondary categories can make one topic count for two families.
  assert.ok(familyTotal >= TOPIC_COUNT);
  assert.equal(TOPIC_FAMILY_COUNTS.get('ضرب الأمثال'), filterTopics({ family: 'ضرب الأمثال' }).length);
});

test('the surah list matches the source file', () => {
  assert.equal(DATA.surahs.length, 114);
  assert.equal(DATA.families.length, 7);
  assert.equal(
    DATA.surahs.reduce((sum, surah) => sum + surah.topics.length, 0),
    TOPIC_COUNT,
  );
  assert.equal(
    DATA.surahs.reduce((sum, surah) => sum + surah.ayah_count, 0),
    TOPIC_AYAH_COUNT,
  );
});
