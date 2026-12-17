import { installHadithEdition, loadHadithEdition } from '../lib/hadith-data';
import { nawawiItems, publishNawawi } from './nawawi-store';

/**
 * The Forty Hadith of Imam al-Nawawi, read from the downloaded edition.
 *
 * The text used to ship inside the bundle. It is now the same file the library
 * offers (`book-nawawi40`, the nawawi40.json book from AhmedBaset/hadith-json at
 * the pinned commit), fetched once at first launch and kept on the device. The
 * ids stay `nawawi-<number>` and the reference stays "الأربعون النووية <number>",
 * so saved reading positions and bookmarks keep pointing at the same hadith.
 */
export const NAWAWI_EDITION = 'book-nawawi40';

let loading: Promise<void> | null = null;

/**
 * Load the edition, downloading it first when it is not on the device. A run
 * that is already in flight is joined rather than repeated. A failure leaves the
 * status `missing` so the screen can offer a retry instead of showing an empty
 * book as if it were complete.
 */
export function ensureNawawiLoaded(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    try {
      let edition = await loadHadithEdition(NAWAWI_EDITION);
      if (!edition) {
        await installHadithEdition(NAWAWI_EDITION);
        edition = await loadHadithEdition(NAWAWI_EDITION);
      }
      const items = nawawiItems(edition);
      publishNawawi(items.length > 0 ? { status: 'ready', items } : { status: 'missing', items: [] });
    } catch {
      publishNawawi({ status: 'missing', items: [] });
    } finally {
      loading = null;
    }
  })();
  return loading;
}
