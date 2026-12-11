/** Swipe-up rule of Discover: a long enough move, or a fast enough flick, in the upward direction. */
export const SWIPE_DISTANCE = 60;
export const SWIPE_VELOCITY = 0.5;

const MIN_MOVE = 10;

/** Only mostly vertical moves of at least MIN_MOVE px are claimed, so taps and sideways drags still reach the trailer. */
export function isVerticalMove(dx: number, dy: number): boolean {
  return Math.abs(dy) >= MIN_MOVE && Math.abs(dy) > Math.abs(dx);
}

export function isSwipeUp(dy: number, vy: number): boolean {
  return dy < -SWIPE_DISTANCE || vy < -SWIPE_VELOCITY;
}
