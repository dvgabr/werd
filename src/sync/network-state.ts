/** Pure connectivity rule (Stage 6 §4): connected and not known to be unreachable. */
export function isOnline(state: { isConnected: boolean | null; isInternetReachable: boolean | null }): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}
