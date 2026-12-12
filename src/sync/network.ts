import NetInfo from '@react-native-community/netinfo';

/**
 * Network state (Stage 6 §4).
 *
 * The queue used to move only when the app came back to the front. This watches
 * the connection itself, so a change made while offline is sent as soon as the
 * network returns, without the user reopening anything.
 */
export { isOnline } from './network-state';
import { isOnline } from './network-state';

export function watchConnectivity(onBackOnline: () => void): () => void {
  let previous: boolean | null = null;
  return NetInfo.addEventListener((state) => {
    const online = isOnline(state);
    if (online && previous === false) onBackOnline();
    previous = online;
  });
}
