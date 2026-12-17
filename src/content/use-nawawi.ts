import { useEffect, useState } from 'react';
import { ensureNawawiLoaded } from './nawawi';
import { getNawawiSnapshot, subscribeNawawi, type NawawiSnapshot } from './nawawi-store';

/**
 * The Forty Hadith as they load: `loading` until the downloaded edition is read,
 * then `ready` with the records, or `missing` when it is not on the device and
 * the fetch failed. Asking for it also starts the download, so any screen that
 * needs the text can open the app's first copy of it.
 */
export function useNawawi(): NawawiSnapshot {
  const [snapshot, setSnapshot] = useState<NawawiSnapshot>(getNawawiSnapshot);

  useEffect(() => subscribeNawawi(() => setSnapshot(getNawawiSnapshot())), []);

  useEffect(() => {
    void ensureNawawiLoaded();
  }, []);

  return snapshot;
}
