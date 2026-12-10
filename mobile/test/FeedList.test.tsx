import { fireEvent, render, screen } from '@testing-library/react-native';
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
