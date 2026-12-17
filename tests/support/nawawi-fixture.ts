import { nawawiItems, publishNawawi } from '../../src/content/nawawi-store';

/**
 * The Forty Hadith now come from a downloaded edition, so the tests that read
 * the provider seed it with this: the same 42 ids and references the real
 * nawawi40.json book produces, with placeholder text where the wording is not
 * what the test is about.
 */
export function seedNawawi(count = 42): void {
  const edition = {
    id: 'book-nawawi40',
    name: 'الأربعون النووية',
    sections: ['الأربعون النووية'],
    hadiths: Array.from({ length: count }, (_, i) => ({
      number: i + 1,
      text: `حديث ${i + 1}`,
      section: 'الأربعون النووية',
    })),
  };
  publishNawawi({ status: 'ready', items: nawawiItems(edition) });
}
