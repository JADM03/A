/** Only the active item and its direct neighbours hold a video player (at most 3 at a time). */
export function isMounted(index: number, active: number): boolean {
  return Math.abs(index - active) <= 1;
}

/** Page under a settled scroll offset, clamped to the list; null while nothing can be computed. */
export function activeIndexFor(offsetY: number, pageHeight: number, count: number): number | null {
  if (pageHeight <= 0 || count === 0) return null;
  return Math.min(count - 1, Math.max(0, Math.round(offsetY / pageHeight)));
}
