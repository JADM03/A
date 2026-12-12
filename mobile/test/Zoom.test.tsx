import { act, fireEvent, screen } from '@testing-library/react-native';
import { createGestureController, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { FeedList } from '../src/components/FeedList';
import { TrailerItem } from '../src/components/TrailerItem';
import { PlaybackProvider } from '../src/feed/PlaybackProvider';
import { ViewTracker } from '../src/feed/viewTracker';
import { catalog, prices as itemPrices } from './fixtures';
import { renderWithSettings as render } from './helpers';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const game = catalog[0];
const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });

function makeProps() {
  const tracker = {
    start: jest.fn(), progress: jest.fn(), ended: jest.fn(), errored: jest.fn(),
    pause: jest.fn(), resume: jest.fn(), finish: jest.fn(), currentAppid: game.appid as number | null,
  };
  return {
    game, prices: itemPrices, height: 800, mounted: true, active: true, muted: true, paused: false,
    userPaused: false, onTogglePause: jest.fn(), onToggleMute: jest.fn(), onAddToCart: jest.fn(), onInfo: jest.fn(),
    onZoomChange: jest.fn(), tracker: tracker as unknown as ViewTracker, platform: 'native' as const,
  };
}
let props = makeProps();
beforeEach(() => { props = makeProps(); });

async function mount(extra: Partial<React.ComponentProps<typeof TrailerItem>> = {}) {
  const view = await render(<PlaybackProvider><TrailerItem {...props} {...extra} /></PlaybackProvider>);
  await fireEvent(screen.getByTestId('long-press-zone'), 'layout', layout(400, 772));
  return view;
}
const pinchController = () => createGestureController(getByGestureTestId('trailer-pinch'));
const panController = () => createGestureController(getByGestureTestId('trailer-pan'));
/** A complete pinch ending at `scale` (relative to where it started). */
async function pinch(scale: number) {
  const g = pinchController();
  await act(async () => { g.begin(); g.activate(); g.update({ scale }); g.end({ scale }); });
}
/** A new finger on the screen: the long press gesture always begins first, which clears the swallowed release. */
async function touchDown() {
  const g = createGestureController(getByGestureTestId('trailer-long-press'));
  await act(async () => { g.begin({ x: 200, y: 300 }); g.fail(); });
}
function layerStyle() {
  const style = Object.assign({}, ...[screen.getByTestId('zoom-layer').props.style].flat(Infinity).filter(Boolean)) as { transform: Record<string, number>[] };
  return Object.assign({}, ...style.transform) as { scale: number; translateX: number; translateY: number };
}
const overlayShown = () => screen.queryByText(game.name) !== null;

describe('pinch zoom', () => {
  test('pinching above 1 hides the overlay and locks the list; back to 1 shows it and unlocks', async () => {
    await mount();
    expect(overlayShown()).toBe(true);
    expect(screen.getByTestId('timeline')).toBeTruthy();
    const g = pinchController();
    await act(async () => { g.begin(); g.activate(); g.update({ scale: 2 }); });
    expect(overlayShown()).toBe(false);
    expect(screen.queryByTestId('timeline')).toBeNull();
    expect(props.onZoomChange).toHaveBeenLastCalledWith(true);
    await act(async () => g.end({ scale: 2 }));
    expect(overlayShown()).toBe(false);

    // Pinching back in to (almost) 1 and letting go restores everything.
    const back = pinchController();
    await act(async () => { back.begin(); back.activate(); back.update({ scale: 0.5 }); back.end({ scale: 0.5 }); });
    expect(overlayShown()).toBe(true);
    expect(screen.getByTestId('timeline')).toBeTruthy();
    expect(props.onZoomChange).toHaveBeenLastCalledWith(false);
    expect(layerStyle().scale).toBe(1);
  });

  test('a pinch that ends just above 1 (under 1.01) snaps back to 1 without hiding anything', async () => {
    await mount();
    await pinch(1.005);
    expect(overlayShown()).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(layerStyle()).toEqual({ scale: 1, translateX: 0, translateY: 0 });
    expect(props.onZoomChange).not.toHaveBeenCalledWith(true);
  });

  test('scale is clamped between 1 and 3', async () => {
    await mount();
    const g = pinchController();
    await act(async () => { g.begin(); g.activate(); g.update({ scale: 5 }); });
    expect(layerStyle().scale).toBe(3);
    await act(async () => { g.update({ scale: 0.1 }); });
    await act(async () => { g.update({ scale: 1.5 }); });
    await act(async () => g.end({ scale: 1.5 }));
    // A zoomed item keeps its scale into the next pinch, which multiplies it and is clamped again.
    const next = pinchController();
    await act(async () => { next.begin(); next.activate(); next.update({ scale: 4 }); });
    expect(layerStyle().scale).toBe(3);
    await act(async () => { next.update({ scale: 0.01 }); });
    await act(async () => next.end({ scale: 0.01 }));
    expect(layerStyle().scale).toBe(1);
  });

  test('one finger moves the zoomed video, limited to its edges', async () => {
    await mount();
    await pinch(2);
    const pan = panController();
    await act(async () => { pan.begin(); pan.activate(); pan.update({ translationX: 50, translationY: -30 }); });
    expect(layerStyle()).toEqual(expect.objectContaining({ scale: 2, translateX: 50, translateY: -30 }));
    // At 2x the video overflows by half its size on each side: 200 x 400 here (400 x 800 item).
    await act(async () => { pan.update({ translationX: 999, translationY: -999 }); });
    expect(layerStyle()).toEqual(expect.objectContaining({ translateX: 200, translateY: -400 }));
    await act(async () => pan.end());
    // Zooming out re-clamps the offset to the smaller overflow.
    await pinch(0.75);
    expect(layerStyle()).toEqual(expect.objectContaining({ scale: 1.5, translateX: 100, translateY: -200 }));
  });

  test('the pan does nothing while not zoomed', async () => {
    await mount();
    const pan = panController();
    await act(async () => { pan.begin(); pan.activate(); pan.update({ translationX: 80, translationY: 80 }); });
    expect(layerStyle()).toEqual({ scale: 1, translateX: 0, translateY: 0 });
  });

  test('a tap still pauses and a double tap still adds to cart while zoomed', async () => {
    await mount();
    await pinch(2);
    await touchDown();
    const item = screen.getByTestId('trailer-item');
    await fireEvent.press(item);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(props.onTogglePause).toHaveBeenCalledTimes(1);
    await fireEvent.press(item);
    await fireEvent.press(item);
    expect(props.onAddToCart).toHaveBeenCalledTimes(1);
    expect(props.onTogglePause).toHaveBeenCalledTimes(1);
  });

  test('the release of a pinch or a pan is not a tap', async () => {
    await mount();
    await pinch(2);
    const pan = panController();
    await act(async () => { pan.begin(); pan.activate(); pan.update({ translationX: 20, translationY: 0 }); pan.end(); });
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(props.onTogglePause).not.toHaveBeenCalled();
  });

  test('zoom resets when the item stops being active', async () => {
    const view = await mount();
    await pinch(2);
    expect(overlayShown()).toBe(false);
    await view.rerender(<PlaybackProvider><TrailerItem {...props} active={false} /></PlaybackProvider>);
    expect(layerStyle()).toEqual({ scale: 1, translateX: 0, translateY: 0 });
    expect(overlayShown()).toBe(true);
    expect(props.onZoomChange).toHaveBeenLastCalledWith(false);
    // Coming back to it starts at 1x.
    await view.rerender(<PlaybackProvider><TrailerItem {...props} active /></PlaybackProvider>);
    expect(layerStyle().scale).toBe(1);
  });

  test('unmounting while zoomed releases the list lock', async () => {
    const view = await mount();
    await pinch(2);
    props.onZoomChange.mockClear();
    await view.unmount();
    expect(props.onZoomChange).toHaveBeenCalledWith(false);
  });

  test('a pinch on an item that is not active does nothing', async () => {
    await mount({ active: false });
    await pinch(2);
    expect(overlayShown()).toBe(true);
    expect(props.onZoomChange).not.toHaveBeenCalled();
  });
});

describe('the feed list while zoomed', () => {
  test('is locked while the item is zoomed and unlocked at 1x, together with the scrub lock', async () => {
    await render(
      <PlaybackProvider>
        <FeedList
          items={catalog.slice(0, 1)} prices={itemPrices} platform="native" active={0} muted paused={false} userPaused={false} onTogglePause={jest.fn()}
          tracker={new ViewTracker()} onActiveChange={jest.fn()} onToggleMute={jest.fn()} onInfo={jest.fn()} listKey="all"
        />
      </PlaybackProvider>,
    );
    await fireEvent(screen.getByTestId('feed-list'), 'layout', layout(400, 800));
    await fireEvent(screen.getByTestId('long-press-zone'), 'layout', layout(400, 772));
    const enabled = () => screen.getByTestId('feed-pager').props.scrollEnabled !== false;
    expect(enabled()).toBe(true);
    const g = createGestureController(getByGestureTestId('trailer-pinch'));
    await act(async () => { g.begin(); g.activate(); g.update({ scale: 2 }); g.end({ scale: 2 }); });
    expect(enabled()).toBe(false);
    const back = createGestureController(getByGestureTestId('trailer-pinch'));
    await act(async () => { back.begin(); back.activate(); back.update({ scale: 0.4 }); back.end({ scale: 0.4 }); });
    expect(enabled()).toBe(true);
  });
});
