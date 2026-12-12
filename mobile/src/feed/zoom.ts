export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
/** Above this the video counts as zoomed: the panel hides and the list stops scrolling. */
export const ZOOM_ON = 1.01;

export function clampScale(scale: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/** Offset limit along one axis: the zoomed video may move until its edge meets the screen edge. */
export function clampPan(offset: number, scale: number, size: number): number {
  const limit = ((scale - 1) * size) / 2;
  return Math.min(limit, Math.max(-limit, offset));
}

export interface ZoomState { scale: number; x: number; y: number }
export const IDLE_ZOOM: ZoomState = { scale: 1, x: 0, y: 0 };

const EASE_MS = 160;

/** Eases from one zoom state to another (a short ease-out); returns a function that stops it. */
export function easeTo(from: ZoomState, to: ZoomState, put: (z: ZoomState) => void): () => void {
  let frame: ReturnType<typeof requestAnimationFrame> | null = null;
  let start: number | null = null;
  const tick = (now: number) => {
    start ??= now;
    const t = Math.min(1, (now - start) / EASE_MS);
    const k = 1 - (1 - t) * (1 - t);
    put(t >= 1 ? to : { scale: from.scale + (to.scale - from.scale) * k, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
    frame = t >= 1 ? null : requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => { if (frame !== null) cancelAnimationFrame(frame); frame = null; };
}
