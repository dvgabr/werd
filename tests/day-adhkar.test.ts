import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_ADHKAR_ITEMS,
  DAY_ADHKAR_SECTIONS,
  dayAdhkarChapters,
  dayAdhkarItem,
} from '../src/data/day-adhkar';
import { hisnChapter } from '../src/data/hisn';

test('the daily adhkar sheet has five sections and twenty-one unique items', () => {
  assert.equal(DAY_ADHKAR_SECTIONS.length, 5);
  assert.deepEqual(
    DAY_ADHKAR_SECTIONS.map((section) => section.items.length),
    [5, 5, 5, 3, 3],
  );
  assert.equal(DAY_ADHKAR_ITEMS.length, 21);
  assert.equal(new Set(DAY_ADHKAR_ITEMS.map((item) => item.id)).size, 21);
  for (const item of DAY_ADHKAR_ITEMS) {
    assert.ok(item.titleAr.trim().length > 0, `${item.id} has an Arabic title`);
    assert.ok(item.titleEn.trim().length > 0, `${item.id} has an English title`);
  }
  assert.equal(dayAdhkarItem('morning')?.titleAr, 'أذكار الصباح');
  assert.equal(dayAdhkarItem('night-waking')?.titleAr, 'أذكار الاستيقاظ أثناء الليل');
  assert.equal(dayAdhkarItem('nope'), undefined);
  assert.equal(dayAdhkarItem(undefined), undefined);
});

test('every daily adhkar item points at bundled Hisn chapters', () => {
  for (const item of DAY_ADHKAR_ITEMS) {
    assert.ok(item.chapters.length > 0, `${item.id} has no chapters`);
    for (const id of item.chapters) {
      assert.ok(hisnChapter(id), `${item.id} points at missing chapter ${id}`);
    }
    assert.deepEqual(
      dayAdhkarChapters(item.id).map((chapter) => chapter.id),
      item.chapters,
    );
  }
  assert.deepEqual(dayAdhkarChapters('toilet').map((chapter) => chapter.number), [6, 7]);
  assert.deepEqual(dayAdhkarChapters('wudu').map((chapter) => chapter.number), [8, 9]);
  assert.deepEqual(dayAdhkarChapters('clothes').map((chapter) => chapter.number), [2, 3, 4, 5]);
  assert.deepEqual(dayAdhkarChapters('ruku-sujud').map((chapter) => chapter.number), [17, 18, 19, 20]);
  assert.deepEqual(dayAdhkarChapters('tashahhud').map((chapter) => chapter.number), [22, 23, 24]);
  assert.equal(dayAdhkarItem('after-prayer')?.prayerSelector, true);
  assert.equal(dayAdhkarItem('morning')?.prayerSelector, undefined);
  assert.deepEqual(dayAdhkarChapters('nope'), []);
  assert.deepEqual(dayAdhkarChapters(undefined), []);
});
