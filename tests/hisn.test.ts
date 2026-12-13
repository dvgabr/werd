import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HISN_CHAPTERS,
  HISN_ENTRY_COUNT,
  HISN_GROUP_CHAPTERS,
  hisnByDhikrId,
  hisnChapter,
  hisnChapterProgress,
  hisnChaptersProgress,
  hisnEntryKey,
  hisnGroupChapters,
  searchHisnChapters,
} from '../src/data/hisn';

/** The titles keep their full vocalisation, so compare without diacritics. */
const plain = (text: string) => text.replace(/[\u064B-\u0652\u0670\u0640]/g, '');

test('the bundled Hisn al-Muslim copy loads every chapter of the book', () => {
  assert.equal(HISN_CHAPTERS.length, 133);
  assert.equal(HISN_CHAPTERS[0].number, 1);
  assert.equal(HISN_CHAPTERS.at(-1)?.number, HISN_CHAPTERS.length);
  assert.deepEqual(
    HISN_CHAPTERS.map((chapter) => chapter.number),
    Array.from({ length: HISN_CHAPTERS.length }, (_, index) => index + 1),
  );
  assert.equal(
    HISN_CHAPTERS.some((chapter) => chapter.title === 'المقدمة'),
    false,
    'the book preface is not an adhkar chapter',
  );
});

test('chapter ids are stable, unique, and match the requested chapter', () => {
  assert.equal(new Set(HISN_CHAPTERS.map((chapter) => chapter.id)).size, HISN_CHAPTERS.length);
  assert.match(plain(hisnChapter('hisn-1')?.title ?? ''), /الاستيقاظ/);
  assert.match(plain(hisnChapter('hisn-27')?.title ?? ''), /الصباح/);
  assert.equal(hisnChapter('hisn-27')?.entries.length, 26);
  assert.match(plain(hisnChapter('hisn-28')?.title ?? ''), /المساء/);
  assert.equal(hisnChapter('hisn-28')?.entries.length, 22);
  assert.equal(hisnChapter('hisn-9999'), undefined);
  assert.equal(hisnChapter(undefined), undefined);
});

test('every chapter carries clean invocations with a count and a reference', () => {
  for (const chapter of HISN_CHAPTERS) {
    assert.ok(chapter.entries.length > 0, `${chapter.id} has no entries`);
    // The bundled source no longer carries chapter audio and no screen plays it,
    // so a chapter is not required to have one. When one is present it must be a
    // real link rather than a broken path.
    assert.ok(chapter.audio === null || /^https:\/\//.test(chapter.audio), `${chapter.id} audio is not a link`);
    for (const entry of chapter.entries) {
      assert.ok(entry.text.length > 0);
      assert.equal(entry.text, entry.text.trim());
      assert.equal(/\r/.test(entry.text), false, `${chapter.id} has no carriage returns`);
      assert.equal(/\t/.test(entry.text), false, `${chapter.id} has no tabs`);
      assert.equal(/\n{3,}/.test(entry.text), false, `${chapter.id} has no blank-line runs`);
      assert.equal(/ {2,}/.test(entry.text), false, `${chapter.id} collapses runs of spaces`);
      assert.equal(/ \n|\n /.test(entry.text), false, `${chapter.id} trims every line`);
      assert.ok(Number.isInteger(entry.count) && entry.count >= 1, `${chapter.id} has a bad count`);
      assert.ok(entry.reference.length > 0, `${chapter.id} has an invocation without a source`);
    }
  }
  assert.equal(
    HISN_ENTRY_COUNT,
    HISN_CHAPTERS.reduce((sum, chapter) => sum + chapter.entries.length, 0),
  );
  assert.equal(HISN_ENTRY_COUNT, 304);
  // Repetition is part of the book, not something the app invents.
  assert.ok(HISN_CHAPTERS.some((chapter) => chapter.entries.some((entry) => entry.count === 3)));
  assert.ok(HISN_CHAPTERS.some((chapter) => chapter.entries.some((entry) => entry.count === 100)));
});

test('invocation line breaks in the source survive and normalise to \\n', () => {
  const multiLine = HISN_CHAPTERS.flatMap((chapter) => chapter.entries).filter((entry) => entry.text.includes('\n'));
  assert.ok(multiLine.length >= 18, 'the book keeps some parts of a dhikr on their own line');
  assert.equal(multiLine.some((entry) => entry.text.includes('\r')), false);

  // A condition printed under a dua stays on a second line instead of joining it.
  const afterSalah = HISN_CHAPTERS.find((chapter) => plain(chapter.title).includes('بعد السلام من الصلاة'));
  assert.ok(afterSalah);
  const condition = afterSalah.entries.find((entry) => entry.text.includes('بَعْدَ صَلَاةِ المَغْرِبِ'));
  assert.ok(condition);
  const lines = condition.text.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[1], /^\(بَعْدَ صَلَاةِ المَغْرِبِ/);
});

test('search ignores vocalisation and alef/ya spelling variants', () => {
  assert.equal(searchHisnChapters('').length, HISN_CHAPTERS.length);
  assert.equal(searchHisnChapters('   ').length, HISN_CHAPTERS.length);

  const waking = searchHisnChapters('الاستيقاظ');
  assert.match(plain(waking[0]?.title ?? ''), /الاستيقاظ/);

  // Written with a bare alef and no hamza, like a normal Arabic keyboard.
  const morning = searchHisnChapters('اذكار الصباح');
  assert.match(plain(morning[0]?.title ?? ''), /الصباح/);

  const sleep = searchHisnChapters('النوم');
  assert.ok(sleep.length >= 2, 'sleep appears in more than one chapter title');

  // Text search reaches inside an invocation, not just titles.
  assert.ok(searchHisnChapters('سبحان الله وبحمده').length > 0);
  assert.equal(searchHisnChapters('zzzz-no-such-dhikr').length, 0);
});

test('progress counts finished invocations per chapter and across the book', () => {
  const chapter = hisnChapter('hisn-1');
  assert.ok(chapter);
  const first = hisnEntryKey(chapter, 0);
  const second = hisnEntryKey(chapter, 1);

  assert.deepEqual(hisnChapterProgress(chapter, {}), { done: 0, total: chapter.entries.length, percent: 0 });

  const oneDone = hisnChapterProgress(chapter, { [first]: { count: chapter.entries[0].count } });
  assert.equal(oneDone.done, 1);
  assert.equal(oneDone.total, chapter.entries.length);
  assert.equal(oneDone.percent, Math.round((1 / chapter.entries.length) * 100));

  // A repeated dhikr in progress is not a finished invocation yet.
  const partial = hisnChapterProgress(chapter, {
    [first]: { count: chapter.entries[0].count },
    [second]: { count: Math.max(0, chapter.entries[1].count - 1) },
  });
  assert.equal(partial.done, 1);

  const everything = Object.fromEntries(
    chapter.entries.map((entry, index) => [hisnEntryKey(chapter, index), { count: entry.count }]),
  );
  assert.equal(hisnChapterProgress(chapter, everything).percent, 100);
});

test('a saved invocation key resolves back to its chapter entry for the log', () => {
  const chapter = hisnChapter('hisn-27');
  assert.ok(chapter);
  const key = hisnEntryKey(chapter, 4);
  const resolved = hisnByDhikrId(key);
  assert.equal(resolved?.chapter.id, 'hisn-27');
  assert.equal(resolved?.entry.text, chapter.entries[4].text);
  assert.equal(hisnByDhikrId('adhkar_morning'), undefined);
  assert.equal(hisnByDhikrId('hisn_999_0'), undefined);
});

test('every group resolves to chapters from the same bundled book', () => {
  const groups = Object.keys(HISN_GROUP_CHAPTERS) as (keyof typeof HISN_GROUP_CHAPTERS)[];
  assert.deepEqual(groups.sort(), ['after', 'evening', 'general', 'home', 'morning', 'mosque', 'sleep', 'waking']);
  for (const group of groups) {
    const chapters = hisnGroupChapters(group);
    assert.ok(chapters.length > 0, `${group} has no chapters`);
    for (const chapter of chapters) {
      assert.ok(HISN_CHAPTERS.some((item) => item.id === chapter.id), `${group} points at a missing chapter`);
    }
  }

  assert.match(plain(hisnGroupChapters('morning')[0]?.title ?? ''), /الصباح/);
  assert.match(plain(hisnGroupChapters('evening')[0]?.title ?? ''), /المساء/);
  assert.match(plain(hisnGroupChapters('after')[0]?.title ?? ''), /بعد السلام/);
  // "Sleep and waking" is one group built from both chapters.
  assert.deepEqual(
    hisnGroupChapters('sleep').map((chapter) => chapter.number).sort((a, b) => a - b),
    [1, 29],
  );
  assert.equal(hisnGroupChapters('home').length, 2);
  assert.equal(hisnGroupChapters('mosque').length, 3);
  assert.equal(hisnGroupChapters('general').length, 4);
  assert.deepEqual(hisnGroupChapters('nope'), []);
  assert.deepEqual(hisnGroupChapters(undefined), []);
});

test('group progress sums the chapters, and stays in sync with the chapter reader', () => {
  const sleep = hisnGroupChapters('sleep');
  const empty = hisnChaptersProgress(sleep, {});
  assert.equal(empty.done, 0);
  assert.equal(empty.total, sleep.reduce((sum, chapter) => sum + chapter.entries.length, 0));
  assert.equal(empty.total, 19);

  const morning = hisnGroupChapters('morning');
  const chapter = morning[0];
  assert.ok(chapter);
  const key = hisnEntryKey(chapter, 0);
  const sessions = { [key]: { count: chapter.entries[0].count } };
  const chapterProgress = hisnChapterProgress(chapter, sessions);
  const groupProgress = hisnChaptersProgress(morning, sessions);
  assert.equal(groupProgress.done, 1);
  assert.equal(groupProgress.done, chapterProgress.done);
  assert.equal(groupProgress.total, chapter.entries.length);
  assert.equal(groupProgress.percent, chapterProgress.percent);
});
