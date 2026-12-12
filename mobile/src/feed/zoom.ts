export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
/** Above this the video counts as zoomed: the panel hides and the list stops scrolling. */
export const ZOOM_ON = 1.01;

export function clampScale(scale: number): number {
  'worklet';
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/** Offset limit along one axis: the zoomed video may move until its edge meets the screen edge. */
export function clampPan(offset: number, scale: number, size: number): number {
  'worklet';
  const limit = ((scale - 1) * size) / 2;
  return Math.min(limit, Math.max(-limit, offset));
}

/** Duration of the animated return to 1x. */
export const SNAP_MS = 160;
