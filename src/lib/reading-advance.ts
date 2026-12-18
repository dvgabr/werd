/**
 * Where a reader lands once the item in front of him is marked read.
 *
 * Both readers move the same way: marking the current item read takes him to the
 * next one, and the last item keeps him where he is — there is nothing after it,
 * so the page must not move to a place that does not exist.
 */
export function nextAfterRead(current: number, total: number): number {
  if (total <= 0) return Math.max(1, current);
  const clamped = Math.min(Math.max(1, current), total);
  return Math.min(clamped + 1, total);
}
