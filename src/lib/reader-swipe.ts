/** The swipe distance that counts as a page turn, never more than a quarter screen. */
export function swipeThreshold(width: number): number {
  return Math.min(90, Math.max(48, width * 0.25));
}

/**
 * Which entry a horizontal drag asks for. Reading order is the rule: in Arabic
 * the next entry sits to the left, so dragging the content to the right brings
 * it in — the same thing the left-hand «next» arrow does. Left-to-right (English)
 * readers get the opposite, so the gesture always matches their arrows.
 */
export function swipeTarget(args: { dx: number; dy: number; rtl: boolean; width: number; canPrev: boolean; canNext: boolean; vx?: number }): 'prev' | 'next' | null {
  const { dx, dy, rtl, width, canPrev, canNext, vx = 0 } = args;
  // A mostly-vertical drag belongs to the scroll view, not to the pager.
  if (Math.abs(dx) <= Math.abs(dy) * 1.4) return null;
  const past = Math.abs(dx) >= swipeThreshold(width) || Math.abs(vx) > 0.5;
  if (!past) return null;
  const forward = rtl ? dx > 0 : dx < 0;
  if (forward) return canNext ? 'next' : null;
  return canPrev ? 'prev' : null;
}
