/** A backup restore/erase cannot interleave with an in-flight cloud write. */
let tail: Promise<unknown> = Promise.resolve();
export function serializeSync<T>(fn: () => Promise<T>): Promise<T> {
  const result = tail.then(fn);
  tail = result.catch(() => {});
  return result;
}
