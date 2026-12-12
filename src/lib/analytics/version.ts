/**
 * A counter every analytics write bumps. The cache keys on it, so a record saved
 * a second ago is never hidden behind a cached result.
 */
let version = 0;

export function analyticsVersion(): number {
  return version;
}

export function bumpAnalyticsVersion(): void {
  version += 1;
}
