import { clampPan } from '../src/feed/zoom';

describe('clampPan', () => {
  test('a wide box is limited by the video width and the letterboxed height', () => {
    // 400 x 300 box: the video is 400 x 225.
    expect(clampPan(999, 2, 'x', 400, 300)).toBe(200);
    expect(clampPan(-999, 2, 'y', 400, 300)).toBe(-75);
    expect(clampPan(30, 2, 'y', 400, 300)).toBe(30);
  });
  test('a tall box has no vertical room until the video outgrows it', () => {
    // 400 x 800 box: the video is 400 x 225 (675 at 3x).
    expect(clampPan(500, 3, 'y', 400, 800)).toBe(0);
    expect(clampPan(999, 3, 'x', 400, 800)).toBe(400);
  });
  test('a box wider than 16:9 is limited by the video height on both axes', () => {
    // 800 x 400 box: the video is 711.1 x 400.
    expect(clampPan(999, 2, 'y', 800, 400)).toBe(200);
    expect(clampPan(999, 2, 'x', 800, 400)).toBeCloseTo(311.11, 1);
  });
  test('1x allows no movement', () => {
    expect(clampPan(50, 1, 'x', 400, 800)).toBe(0);
    expect(clampPan(50, 1, 'y', 400, 800)).toBe(0);
  });
});
