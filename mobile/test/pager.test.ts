import { activeIndexFor, alignedPageFor, isMounted } from '../src/feed/pager';

test('only the active item and its direct neighbours hold a player', () => {
  const mounted = Array.from({ length: 10 }, (_, i) => i).filter((i) => isMounted(i, 4));
  expect(mounted).toEqual([3, 4, 5]);
  expect(Array.from({ length: 10 }, (_, i) => i).filter((i) => isMounted(i, 0))).toEqual([0, 1]);
});
test('active index is the nearest page, clamped to the list', () => {
  expect(activeIndexFor(0, 800, 20)).toBe(0);
  expect(activeIndexFor(1590, 800, 20)).toBe(2);
  expect(activeIndexFor(1210, 800, 20)).toBe(2);
  expect(activeIndexFor(1190, 800, 20)).toBe(1);
  expect(activeIndexFor(-50, 800, 20)).toBe(0);
  expect(activeIndexFor(99999, 800, 20)).toBe(19);
  expect(activeIndexFor(800, 0, 20)).toBeNull();
  expect(activeIndexFor(800, 800, 0)).toBeNull();
});
test('a drag that ends exactly on a page is settled there; a drag that ends between pages is not', () => {
  expect(alignedPageFor(1600, 800, 20)).toBe(2);
  expect(alignedPageFor(1600.4, 800, 20)).toBe(2);
  expect(alignedPageFor(0, 800, 20)).toBe(0);
  expect(alignedPageFor(1450, 800, 20)).toBeNull();
  expect(alignedPageFor(1600, 0, 20)).toBeNull();
  expect(alignedPageFor(1600, 800, 0)).toBeNull();
});
