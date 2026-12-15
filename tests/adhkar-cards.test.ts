import test from 'node:test';
import assert from 'node:assert/strict';

import { HISN_SPLITS } from '../src/data/adhkar-cards';
import { hisnChapter, hisnGroupChapters, type HisnChapter } from '../src/data/hisn';
import { adhkarCardKey, adhkarCards, adhkarCardsProgress, adhkarChaptersProgress, adhkarSessionsByCard, splitHisnEntry, tasbihCardText } from '../src/lib/adhkar-cards';
import type { PrayerKey } from '../src/types';

const chapter = (id: string): HisnChapter => {
  const found = hisnChapter(id);
  assert.ok(found, `chapter ${id} is bundled`);
  return found as HisnChapter;
};

const entriesOf = (cards: ReturnType<typeof adhkarCards>) => [...new Set(cards.map((card) => card.entry))];

test('a split invocation is only sliced, never reworded', () => {
  for (const [chapterId, splits] of Object.entries(HISN_SPLITS)) {
    const source = chapter(chapterId);
    for (const split of splits) {
      const entry = source.entries[split.entry];
      assert.ok(entry, `${chapterId} entry ${split.entry} exists`);
      const parts = splitHisnEntry(entry, split);
      assert.equal(parts.length, split.counts.length, `${chapterId} entry ${split.entry} part count`);
      assert.deepEqual(parts.map((part) => part.count), split.counts);

      // Every part is an exact slice of the book's own text.
      for (const part of parts) {
        assert.ok(part.text.trim().length > 0, 'no empty part');
        assert.ok(entry.text.includes(part.text), 'part is a slice of the source text');
      }
      // Rejoining the parts with the book's own separators gives the source back.
      let rejoined = parts[0].text;
      split.boundaries.forEach((boundary, index) => {
        rejoined += boundary + parts[index + 1].text;
      });
      assert.equal(rejoined, entry.text);
    }
  }
});

test('a missing separator leaves the invocation whole instead of inventing a split', () => {
  const entry = { text: 'نص لا يحتوي الفاصل', count: 1, reference: '' };
  const parts = splitHisnEntry(entry, { entry: 0, boundaries: ['\n\n'], counts: [1, 1] });
  assert.deepEqual(parts, [{ text: entry.text, count: 1 }]);
});

test('after the salaam: three tasbih cards of 33, the tahlil, and three Quls cards', () => {
  const after = chapter('hisn-25');
  const fajr = adhkarCards(after, 'fajr');

  const tasbih = fajr.filter((card) => card.entry === 3);
  assert.deepEqual(tasbih.map((card) => card.count), [33, 33, 33, 1]);
  assert.equal(tasbih[0].text.trim(), tasbih[0].text.trim());
  assert.ok(tasbih[1].text.startsWith('و'), 'the book joins the second with a waw');
  assert.ok(tasbih[2].text.startsWith('و'), 'the book joins the third with a waw');
  assert.ok(tasbih[3].text.length > tasbih[0].text.length, 'the tahlil is its own longer card');

  const quls = fajr.filter((card) => card.entry === 4);
  assert.equal(quls.length, 3);
  assert.deepEqual(quls.map((card) => card.count), [3, 3, 3]);
  assert.equal(new Set(quls.map((card) => card.text)).size, 3);
  for (const card of quls) assert.ok(card.reference.length > 0, 'each Quls card keeps the reference');
});

test('the Quls are recited three times after Fajr and Maghrib, once after the others', () => {
  const after = chapter('hisn-25');
  const countsFor = (prayer: PrayerKey) =>
    adhkarCards(after, prayer).filter((card) => card.entry === 4).map((card) => card.count);
  assert.deepEqual(countsFor('fajr'), [3, 3, 3]);
  assert.deepEqual(countsFor('maghrib'), [3, 3, 3]);
  assert.deepEqual(countsFor('dhuhr'), [1, 1, 1]);
  assert.deepEqual(countsFor('asr'), [1, 1, 1]);
  assert.deepEqual(countsFor('isha'), [1, 1, 1]);
});

test('an invocation tied to one prayer does not appear for the others', () => {
  const after = chapter('hisn-25');
  const present = (prayer: PrayerKey) => entriesOf(adhkarCards(after, prayer));

  // (بعد صلاة المغرب والصبح) and (بعد السلام من صلاة الفجر)
  assert.ok(present('fajr').includes(6), 'Fajr sees the maghrib-and-fajr tahlil');
  assert.ok(present('fajr').includes(7), 'Fajr sees its own dua');
  assert.ok(present('maghrib').includes(6), 'Maghrib sees the maghrib-and-fajr tahlil');
  assert.ok(!present('maghrib').includes(7), 'Maghrib does not see the Fajr dua');
  for (const prayer of ['dhuhr', 'asr', 'isha'] as PrayerKey[]) {
    assert.ok(!present(prayer).includes(6), `${prayer} does not see the Fajr and Maghrib tahlil`);
    assert.ok(!present(prayer).includes(7), `${prayer} does not see the Fajr dua`);
  }
  // Everything else stays in every prayer.
  for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]) {
    for (const entry of [0, 1, 2, 3, 4, 5]) assert.ok(present(prayer).includes(entry), `${prayer} keeps entry ${entry}`);
  }
});

test('the evening chapter shows the three Quls as three cards; the morning already does', () => {
  const evening = chapter('hisn-28');
  const eveningCards = adhkarCards(evening, 'maghrib');
  const quls = eveningCards.filter((card) => card.entry === 2);
  assert.equal(quls.length, 3);
  assert.deepEqual(quls.map((card) => card.count), [3, 3, 3]);
  assert.equal(new Set(quls.map((card) => card.text)).size, 3);
  assert.equal(eveningCards.length, evening.entries.length + 2, 'only that invocation was split');

  const morning = chapter('hisn-27');
  const morningCards = adhkarCards(morning, 'fajr');
  assert.equal(morningCards.length, morning.entries.length, 'the morning chapter needs no split');
  const morningQuls = morningCards.filter((card) => card.entry >= 2 && card.entry <= 4);
  assert.deepEqual(morningQuls.map((card) => card.count), [3, 3, 3]);
});

test('session keys stay unique and carry the chosen prayer', () => {
  const after = chapter('hisn-25');
  const fajr = adhkarCards(after, 'fajr');
  const dhuhr = adhkarCards(after, 'dhuhr');
  assert.equal(new Set(fajr.map((card) => card.key)).size, fajr.length);
  assert.ok(fajr.every((card) => card.key.endsWith('@fajr')));
  assert.ok(dhuhr.every((card) => card.key.endsWith('@dhuhr')));
  assert.notEqual(fajr[0].key, dhuhr[0].key);

  // Browsing the whole book keeps the book's own keys, including the first part
  // of a split invocation under the key it already had.
  const browse = adhkarCards(after);
  assert.equal(adhkarCardKey(after, 3, 0), 'hisn_25_3');
  assert.ok(browse.some((card) => card.key === 'hisn_25_3'));
  assert.ok(browse.some((card) => card.key === 'hisn_25_3_1'));
  assert.ok(browse.every((card) => !card.key.includes('@')));
});

test('progress counts cards, not source paragraphs', () => {
  const after = chapter('hisn-25');
  const cards = adhkarCards(after, 'dhuhr');
  const sessions: Record<string, { count: number }> = {};
  for (const card of cards) sessions[card.key] = { count: card.count };
  assert.deepEqual(adhkarCardsProgress(cards, sessions), { done: cards.length, total: cards.length, percent: 100 });
  assert.deepEqual(adhkarCardsProgress(cards, {}), { done: 0, total: cards.length, percent: 0 });
});

test('the after-prayer tasbih cards carry their plain names', () => {
  const after = chapter('hisn-25');
  const cards = adhkarCards(after).filter((card) => card.entry === 3);
  assert.deepEqual(
    cards.map((card) => card.title),
    ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله وحده لا شريك له'],
  );
  // The name is a heading only: every card text is still the book's own words.
  const source = after.entries[3].text;
  for (const card of cards) assert.ok(source.includes(card.text), 'text stays a slice of the source');
  // The count chip keeps its own number now that the name carries no count.
  assert.deepEqual(cards.map((card) => card.count), [33, 33, 33, 1]);
  // A whole invocation has no heading, so nothing else changes.
  const plain = adhkarCards(after).filter((card) => card.entry === 0);
  assert.equal(plain[0].title, undefined);
});

test('the split tasbih cards drop the waw and the repeat note from the line only', () => {
  const after = chapter('hisn-25');
  const cards = adhkarCards(after).filter((card) => card.entry === 3);
  assert.deepEqual(
    cards.map((card) => card.displayText),
    ['سُبْحَانَ اللَّهُ', 'الحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ المُلْكُ وَلَهُ الحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ'],
  );
  // The stored text is untouched, so rejoining the parts still gives the book back.
  const source = after.entries[3].text;
  for (const card of cards) {
    assert.ok(source.includes(card.text), 'text stays a slice of the source');
    assert.ok(!card.displayText?.includes('('), 'no parenthetical in the display line');
  }
  assert.deepEqual(cards.map((card) => card.count), [33, 33, 33, 1]);
  // Only the split cards are trimmed: a whole invocation renders as stored.
  for (const card of adhkarCards(after).filter((row) => row.entry !== 3)) {
    assert.equal(card.displayText, undefined, `${card.key} keeps its stored text`);
  }
  // The transform itself leaves a plain line alone.
  assert.equal(tasbihCardText('سُبْحَانَ اللَّهِ'), 'سُبْحَانَ اللَّهِ');
});

test('a dhikr said after any prayer counts on its group row', () => {
  // The reader writes one key per prayer (hisn_25_0@fajr). The home row reads
  // the card key without a prayer, so it used to sit at zero forever.
  const chapters = hisnGroupChapters('after');
  assert.ok(chapters.length > 0, 'the post-prayer group has chapters');
  const cards = adhkarCards(chapters[0], 'fajr');
  const first = cards[0];
  assert.ok(first.key.includes('@fajr'), 'a chosen prayer is part of the key');
  const sessions = { [first.key]: { count: first.count } };

  assert.equal(adhkarChaptersProgress(chapters, sessions).done, 0, 'the raw key is not the card key');
  const folded = adhkarSessionsByCard(sessions);
  assert.equal(adhkarChaptersProgress(chapters, folded).done, 1, 'dropping the prayer finds the card');
});

test('folding prayer keys keeps the highest count for a card', () => {
  const folded = adhkarSessionsByCard({
    'hisn_25_0@fajr': { count: 1 },
    'hisn_25_0@asr': { count: 3 },
    'hisn_25_1': { count: 2 },
  });
  assert.equal(folded['hisn_25_0']?.count, 3, 'the furthest count wins');
  assert.equal(folded['hisn_25_1']?.count, 2, 'keys without a prayer stay as they are');
});
