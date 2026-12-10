import { fireEvent, render, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';
import * as expoVideo from 'expo-video';
import { ScrollView } from 'react-native';
import { FeedList } from '../src/components/FeedList';
import { ViewTracker } from '../src/feed/viewTracker';
import { catalog, prices } from './fixtures';

const items = catalog.slice(0, 5);
const scroll = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } });

async function renderList(onActiveChange: jest.Mock) {
  await render(
    <FeedList
      items={items} prices={prices} platform="native" active={0} muted paused={false}
      tracker={new ViewTracker()} onActiveChange={onActiveChange} onToggleMute={jest.fn()} onInfo={jest.fn()} listKey="all"
    />,
  );
  await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  return screen.getByTestId('feed-pager');
}

test('a drag that ends aligned to a page settles it without waiting for momentum, only once', async () => {
  const onActiveChange = jest.fn();
  const list = await renderList(onActiveChange);
  await fireEvent(list, 'scrollEndDrag', scroll(800));
  expect(onActiveChange.mock.calls).toEqual([[1]]);
  // Platforms that still send a momentum end for the same page must not activate it again.
  await fireEvent(list, 'momentumScrollEnd', scroll(800));
  expect(onActiveChange.mock.calls).toEqual([[1]]);
});

test('a drag that ends between pages waits for the momentum end', async () => {
  const onActiveChange = jest.fn();
  const list = await renderList(onActiveChange);
  await fireEvent(list, 'scrollEndDrag', scroll(1300));
  expect(onActiveChange).not.toHaveBeenCalled();
  await fireEvent(list, 'momentumScrollEnd', scroll(1600));
  expect(onActiveChange.mock.calls).toEqual([[2]]);
});

describe('filter change', () => {
  // expo-video resolves to mobile/__mocks__/expo-video.tsx (see TrailerItem.test.tsx); import it through 'expo-video'.
  const { players, resetPlayers } = expoVideo as unknown as typeof import('../__mocks__/expo-video');
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  let prefetch: jest.SpyInstance;
  beforeEach(() => {
    resetPlayers();
    scrollTo.mockClear();
    prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
  });
  afterEach(() => prefetch.mockRestore());

  const element = (list: typeof items, listKey: string) => (
    <FeedList
      items={list} prices={prices} platform="native" active={0} muted paused={false}
      tracker={new ViewTracker()} onActiveChange={jest.fn()} onToggleMute={jest.fn()} onInfo={jest.fn()} listKey={listKey}
    />
  );
  async function mount(list: typeof items, listKey: string) {
    await render(element(list, listKey));
    await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  }

  test('a new list key keeps the list mounted and scrolls it back to the top', async () => {
    await mount(items, 'all');
    const before = [...players];
    expect(before.length).toBeGreaterThan(0);
    expect(scrollTo).not.toHaveBeenCalled();
    await screen.rerender(element(items, 'genre:RPG'));
    // Same first items: their cells (and players) survive instead of being rebuilt from scratch.
    expect(players).toEqual(before);
    before.forEach((p) => expect(p.release).not.toHaveBeenCalled());
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 0, animated: false }));
  });

  test('the covers of the next items are prefetched for every new list', async () => {
    await mount(items, 'all');
    expect(prefetch).toHaveBeenCalledWith(items.slice(0, 6).map((g) => g.trailer.thumbnail));
    const next = catalog.slice(10, 20);
    await screen.rerender(element(next, 'genre:RPG'));
    expect(prefetch).toHaveBeenLastCalledWith(next.slice(0, 6).map((g) => g.trailer.thumbnail));
  });
});
