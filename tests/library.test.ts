import test from 'node:test';
import assert from 'node:assert/strict';

import { LIBRARY_ITEMS, LIBRARY_KINDS, libraryItem, libraryItemsOfKind } from '../src/data/library';
import { parseHadithEdition } from '../src/lib/hadith-parse';

test('every catalog item names a publisher, a licence and a source page', () => {
  assert.ok(LIBRARY_ITEMS.length > 0);
  for (const item of LIBRARY_ITEMS) {
    assert.ok(item.title.trim().length > 0, `${item.id} has a title`);
    assert.ok(item.publisher.trim().length > 0, `${item.id} names its publisher`);
    assert.ok(item.licence.trim().length > 0, `${item.id} records a licence`);
    assert.match(item.sourcePage, /^https:\/\//, `${item.id} links a source page`);
    if (item.install.type === 'hadith') {
      assert.match(item.install.url, /^https:\/\//, `${item.id} downloads over https`);
      assert.ok((item.bytes ?? 0) > 0, `${item.id} records the size it measured`);
    }
  }
});

test('the shelves are the three kinds and every item sits on one', () => {
  assert.deepEqual(LIBRARY_KINDS.map((entry) => entry.kind), ['tafsir', 'hadith', 'book']);
  for (const item of LIBRARY_ITEMS) {
    assert.ok(LIBRARY_KINDS.some((entry) => entry.kind === item.kind), `${item.id} has a shelf`);
  }
  // The tafsir shelf is built from the editions the reader itself knows.
  const tafsir = libraryItemsOfKind('tafsir');
  assert.ok(tafsir.length >= 2, 'the bundled tafsir plus at least one more');
  assert.ok(tafsir.some((item) => item.install.type === 'tafsir' && item.install.sourceId === 'muyassar'));
  assert.ok(tafsir.some((item) => item.install.type === 'tafsir' && item.install.sourceId !== 'muyassar'));
  // At least one real hadith collection beyond what the app bundles.
  assert.ok(libraryItemsOfKind('hadith').length >= 1);
  // The book shelf carries the readable texts he asked for.
  assert.ok(libraryItemsOfKind('book').length >= 3);
  assert.ok(libraryItemsOfKind('book').some((item) => item.title.includes('رياض الصالحين')));
  // The repo states no licence, so the entry says so instead of naming one.
  for (const item of [...libraryItemsOfKind('hadith'), ...libraryItemsOfKind('book')]) {
    assert.ok(item.licence.includes('غير محدد'), `${item.id} states the licence is unstated`);
  }
  assert.equal(libraryItem('hadith-bukhari')?.install.type, 'hadith');
});

test('a downloaded hadith file is parsed, and a broken one is refused', () => {
  const good = {
    metadata: { name: 'Sahih al Bukhari', sections: { '1': 'Revelation' } },
    hadiths: [
      { hadithnumber: 1, text: 'إنما الأعمال بالنيات', reference: { book: 1 } },
      { hadithnumber: 2, text: '   ', reference: { book: 1 } },
    ],
  };
  const parsed = parseHadithEdition('ara-bukhari', good);
  assert.equal(parsed.name, 'Sahih al Bukhari');
  assert.equal(parsed.hadiths.length, 1, 'the empty entry is dropped');
  assert.equal(parsed.hadiths[0].section, 'Revelation');

  // An interrupted download or a truncated file must not become a book.
  assert.throws(() => parseHadithEdition('ara-bukhari', {}), /no hadiths/);
  assert.throws(() => parseHadithEdition('ara-bukhari', { hadiths: [] }), /no hadiths/);
  assert.throws(() => parseHadithEdition('ara-bukhari', null), /no hadiths/);
});

test('the repository shape is parsed with the Arabic column only', () => {
  const payload = {
    metadata: { arabic: { title: 'صحيح البخاري' }, english: { title: 'Sahih al Bukhari' } },
    chapters: [{ id: 1, arabic: 'بدء الوحي' }],
    hadiths: [
      { id: 1, idInBook: 1, chapterId: 1, arabic: 'إنما الأعمال بالنيات', english: 'Actions are by intentions' },
      { id: 2, idInBook: 2, chapterId: 1, arabic: '   ', english: 'blank' },
    ],
  };
  const parsed = parseHadithEdition('hadith-bukhari', payload);
  assert.equal(parsed.name, 'صحيح البخاري');
  assert.equal(parsed.hadiths.length, 1);
  assert.equal(parsed.hadiths[0].text, 'إنما الأعمال بالنيات');
  assert.equal(parsed.hadiths[0].section, 'بدء الوحي');
  // No English column reaches the reader.
  assert.ok(!JSON.stringify(parsed).includes('Actions are by intentions'));
});
