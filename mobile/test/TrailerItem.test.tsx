import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithSettings as render } from './helpers';
import * as expoVideo from 'expo-video';
import { TrailerItem } from '../src/components/TrailerItem';
import { en as copy } from '../src/i18n/strings';
import { ViewTracker } from '../src/feed/viewTracker';
import { catalog, prices } from './fixtures';

// expo-video resolves to mobile/__mocks__/expo-video.tsx automatically (no jest.mock call needed).
// Import it through 'expo-video' so the test sees the same instance the components use.
const { emitStatus, players, resetPlayers } = expoVideo as unknown as typeof import('../__mocks__/expo-video');

function makeProps() {
  const tracker = {
    start: jest.fn(), progress: jest.fn(), ended: jest.fn(), errored: jest.fn(),
    pause: jest.fn(), resume: jest.fn(), finish: jest.fn(), currentAppid: catalog[0].appid as number | null,
  };
  return {
    game: catalog[0], prices, height: 800, mounted: true, active: true, muted: true, paused: false,
    inCart: false, userPaused: false, onTogglePause: jest.fn(), onToggleMute: jest.fn(), onAddToCart: jest.fn(), onToggleCart: jest.fn(), onInfo: jest.fn(), tracker: tracker as unknown as ViewTracker & typeof tracker, platform: 'native' as const,
  };
}
let props = makeProps();
beforeEach(() => { resetPlayers(); props = makeProps(); });

test('far items show only the thumbnail', async () => {
  await render(<TrailerItem {...props} mounted={false} active={false} />);
  expect(screen.queryByTestId('video-view')).toBeNull();
  expect(screen.getByTestId('thumbnail')).toBeTruthy();
  expect(players).toHaveLength(0);
});
test('active item plays, preloaded neighbour stays paused', async () => {
  await render(<TrailerItem {...props} mounted active />);
  const [fakePlayer] = players;
  expect(fakePlayer.play).toHaveBeenCalled();
  expect(fakePlayer.loop).toBe(true);
  expect(fakePlayer.timeUpdateEventInterval).toBe(0.25);
  await render(<TrailerItem {...props} mounted active={false} />);
  const fakePlayer2 = players[1];
  expect(fakePlayer2.play).not.toHaveBeenCalled();
});
test('player error shows thumbnail with "Trailer unavailable" and marks the view as errored', async () => {
  await render(<TrailerItem {...props} mounted active />);
  await act(async () => emitStatus('error'));
  expect(screen.getByText(copy.trailerUnavailable)).toBeTruthy();
  expect(screen.queryByTestId('video-view')).toBeNull();
  expect(props.tracker.errored).toHaveBeenCalled();
});
test('progress and loop end feed the tracker only while active', async () => {
  await render(<TrailerItem {...props} mounted active />);
  const [player] = players;
  player.duration = 40;
  await act(async () => { player.emit('timeUpdate', { currentTime: 10 }); player.emit('playToEnd'); });
  expect(props.tracker.progress).toHaveBeenCalledWith(0.25);
  expect(props.tracker.ended).toHaveBeenCalledTimes(1);
  await screen.rerender(<TrailerItem {...props} mounted active={false} />);
  await act(async () => { player.emit('timeUpdate', { currentTime: 20 }); player.emit('playToEnd'); });
  expect(props.tracker.progress).toHaveBeenCalledTimes(1);
  expect(props.tracker.ended).toHaveBeenCalledTimes(1);
});
test('pause and mute', async () => {
  await render(<TrailerItem {...props} mounted active />);
  const [player] = players;
  expect(player.muted).toBe(true);
  await screen.rerender(<TrailerItem {...props} mounted active paused muted={false} />);
  expect(player.pause).toHaveBeenCalled();
  expect(player.muted).toBe(false);
});
describe('double tap and cart', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

  test('a single tap calls onTogglePause and not mute', async () => {
    await render(<TrailerItem {...props} />);
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await wait(249);
    expect(props.onTogglePause).not.toHaveBeenCalled();
    await wait(1);
    expect(props.onTogglePause).toHaveBeenCalledTimes(1);
    expect(props.onToggleMute).not.toHaveBeenCalled();
    expect(props.onAddToCart).not.toHaveBeenCalled();
  });

  test('shows the play icon while userPaused', async () => {
    await render(<TrailerItem {...props} />);
    expect(screen.queryByTestId('play-icon')).toBeNull();
    await screen.rerender(<TrailerItem {...props} userPaused />);
    expect(screen.getByTestId('play-icon')).toBeTruthy();
  });

  test('a double tap adds to cart and does not toggle pause', async () => {
    await render(<TrailerItem {...props} />);
    expect(screen.queryByTestId('cart-burst')).toBeNull();
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await wait(100);
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await wait(500);
    expect(props.onAddToCart).toHaveBeenCalledTimes(1);
    expect(props.onAddToCart).toHaveBeenCalledWith(props.game);
    expect(props.onTogglePause).not.toHaveBeenCalled();
    expect(props.onToggleMute).not.toHaveBeenCalled();
    expect(screen.getByTestId('cart-burst')).toBeTruthy();
  });
  test('a pending single tap is dropped when the item stops being active or unmounts', async () => {
    await render(<TrailerItem {...props} />);
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await screen.rerender(<TrailerItem {...props} active={false} />);
    await wait(500);
    expect(props.onTogglePause).not.toHaveBeenCalled();
    await screen.rerender(<TrailerItem {...props} active />);
    await fireEvent.press(screen.getByTestId('trailer-item'));
    await screen.unmount();
    await wait(500);
    expect(props.onTogglePause).not.toHaveBeenCalled();
  });
  test('overlay cart button toggles membership and follows inCart', async () => {
    await render(<TrailerItem {...props} />);
    await fireEvent.press(screen.getByLabelText(copy.addToCart));
    expect(props.onToggleCart).toHaveBeenCalledWith(props.game);
    expect(props.onToggleMute).not.toHaveBeenCalled();
    await screen.rerender(<TrailerItem {...props} inCart />);
    expect(screen.getByLabelText(copy.removeFromCart)).toBeTruthy();
  });
});
test('leaving the preload window releases the player', async () => {
  await render(<TrailerItem {...props} mounted active={false} />);
  const [player] = players;
  await screen.rerender(<TrailerItem {...props} mounted={false} active={false} />);
  expect(player.release).toHaveBeenCalled();
  expect(screen.queryByTestId('video-view')).toBeNull();
});
test('events from the outgoing player are not credited to the view that replaced it', async () => {
  const [a, b] = [catalog[0], catalog[1]];
  const tracker = new ViewTracker(() => 0);
  tracker.start(a.appid);
  await render(<TrailerItem {...props} game={a} tracker={tracker} mounted active />);
  const [playerA] = players;
  playerA.duration = 40;
  // The pager switches the tracker to B before React commits A's active={false}.
  tracker.finish();
  tracker.start(b.appid);
  await act(async () => { playerA.emit('timeUpdate', { currentTime: 39 }); playerA.emit('playToEnd'); emitStatus('error', playerA); });
  expect(tracker.finish()).toEqual({ appid: b.appid, stats: { dwellMs: 0, maxProgress: 0, endedCount: 0, errored: false } });
});
test('overlay shows the region price and the info button opens the game, without toggling the sound', async () => {
  const onSale = catalog.find((g) => g.groups.includes('sale'))!;
  await render(<TrailerItem {...props} game={onSale} />);
  expect(screen.getByText(onSale.name)).toBeTruthy();
  expect(screen.getByText(prices.prices[String(onSale.appid)].formatted)).toBeTruthy();
  expect(screen.getByText('-50%')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(copy.gameDetails));
  expect(props.onInfo).toHaveBeenCalledWith(onSale.appid);
  expect(props.onToggleMute).not.toHaveBeenCalled();
});

describe('fitting the screen', () => {
  test('far items show the whole cover over a blurred backdrop', async () => {
    await render(<TrailerItem {...props} mounted={false} active={false} />);
    const backdrop = screen.getByTestId('backdrop');
    expect(backdrop.props.contentFit).toBe('cover');
    expect(backdrop.props.blurRadius).toBeGreaterThan(0);
    expect(screen.getByTestId('thumbnail').props.contentFit).toBe('contain');
  });
  test('the video and its cover are shown whole, over the backdrop', async () => {
    await render(<TrailerItem {...props} mounted active />);
    expect(screen.getByTestId('backdrop')).toBeTruthy();
    expect(screen.getByTestId('video-view').props.contentFit).toBe('contain');
    expect(screen.getByTestId('thumbnail').props.contentFit).toBe('contain');
  });
});

describe('loading indicator', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

  test('a slow active trailer shows a spinner after 600 ms, until its first frame', async () => {
    await render(<TrailerItem {...props} mounted active />);
    await wait(500);
    expect(screen.queryByTestId('trailer-loading')).toBeNull();
    await wait(100);
    expect(screen.getByTestId('trailer-loading')).toBeTruthy();
    await fireEvent(screen.getByTestId('video-view'), 'firstFrameRender');
    expect(screen.queryByTestId('trailer-loading')).toBeNull();
  });
  test('a preloading neighbour never shows the spinner', async () => {
    await render(<TrailerItem {...props} mounted active={false} />);
    await wait(1000);
    expect(screen.queryByTestId('trailer-loading')).toBeNull();
  });
  test('a frame before 600 ms means no spinner at all', async () => {
    await render(<TrailerItem {...props} mounted active />);
    await fireEvent(screen.getByTestId('video-view'), 'firstFrameRender');
    await wait(1000);
    expect(screen.queryByTestId('trailer-loading')).toBeNull();
  });
  test('an error hides the spinner', async () => {
    await render(<TrailerItem {...props} mounted active />);
    await wait(600);
    await act(async () => emitStatus('error'));
    expect(screen.queryByTestId('trailer-loading')).toBeNull();
  });
});
