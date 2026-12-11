import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithSettings as render } from './helpers';
import { Platform } from 'react-native';
import type { CatalogGame, RegionPrices } from '@shared/catalog';
import * as expoVideo from 'expo-video';
import Index from '../app/index';
import { en as copy } from '../src/i18n/strings';
import type { KeyValueStore } from '../src/data/catalogClient';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { MuteProvider } from '../src/feed/MuteProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { ViewTracker } from '../src/feed/viewTracker';
import { catalog, prices, seeded } from './fixtures';
import { fakeFetch, memoryStore } from './helpers';

const { players, resetPlayers } = expoVideo as unknown as typeof import('../__mocks__/expo-video');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush }),
}));

const catalogWithoutUpcoming = catalog.filter((g) => !g.comingSoon);
const pricesUs: RegionPrices = { ...prices, region: 'us', currency: 'USD' };

function renderFeedScreen({ catalog: games, fetchFn, profileStore = memoryStore() }: { catalog: CatalogGame[]; fetchFn?: typeof fetch; profileStore?: KeyValueStore }) {
  const routes = { '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games }, '/prices/us.json': pricesUs };
  return render(
    <CatalogDataProvider region="us" deps={{ fetchFn: fetchFn ?? fakeFetch(routes), store: memoryStore() }}>
      <ProfileProvider store={profileStore}>
        <MuteProvider>
          <Index />
        </MuteProvider>
      </ProfileProvider>
    </CatalogDataProvider>,
  );
}

let random: jest.SpyInstance;
beforeEach(() => { resetPlayers(); mockPush.mockClear(); random = jest.spyOn(Math, 'random').mockImplementation(seeded(7)); });
afterEach(() => random.mockRestore());

test('filter with no matches shows the empty state and chips stay usable', async () => {
  await renderFeedScreen({ catalog: catalogWithoutUpcoming });
  await fireEvent.press(await screen.findByText('Coming soon'));
  expect(screen.getByText('No games match this filter')).toBeTruthy();
  await fireEvent.press(screen.getByText('For you'));
  expect(screen.queryByText('No games match this filter')).toBeNull();
});

test('chips come from the catalog genres', async () => {
  await renderFeedScreen({ catalog: catalogWithoutUpcoming });
  expect(await screen.findByText('RPG')).toBeTruthy();
  expect(screen.getByText('Action')).toBeTruthy();
  expect(screen.getByText(copy.chips.sale)).toBeTruthy();
});

test('a load error shows the error state and retry loads the feed', async () => {
  let fail = true;
  const ok = fakeFetch({ '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games: catalogWithoutUpcoming }, '/prices/us.json': pricesUs });
  const fetchFn = ((input: Parameters<typeof fetch>[0]) => (fail ? fakeFetch({})(input) : ok(input))) as typeof fetch;
  await renderFeedScreen({ catalog: catalogWithoutUpcoming, fetchFn });
  expect(await screen.findByText(copy.loadError)).toBeTruthy();
  fail = false;
  await fireEvent.press(screen.getByText(copy.retry));
  expect(await screen.findByText(copy.chips.all)).toBeTruthy();
  expect(screen.queryByText(copy.loadError)).toBeNull();
});

test('picking a genre chip counts as interest in that genre', async () => {
  const profileStore = memoryStore();
  await renderFeedScreen({ catalog: catalogWithoutUpcoming, profileStore });
  await fireEvent.press(await screen.findByText('RPG'));
  expect(screen.getByRole('button', { name: 'RPG', selected: true })).toBeTruthy();
  await screen.unmount(); // flushes the pending profile save
  const saved = JSON.parse((await profileStore.getItem('profile:v1'))!);
  expect(saved.weights.RPG).toBe(0.5);
});

test('"For you" with nothing to show does not talk about a filter', async () => {
  await renderFeedScreen({ catalog: [] });
  expect(await screen.findByText(copy.noGames)).toBeTruthy();
  expect(screen.queryByText(copy.noMatches)).toBeNull();
});

describe('on web', () => {
  beforeEach(() => { jest.replaceProperty(Platform, 'OS', 'web'); });
  afterEach(() => { jest.restoreAllMocks(); });

  test('a catalog with no web-playable trailer explains that web playback is coming, on every chip', async () => {
    const hlsOnly = catalogWithoutUpcoming.map((g) => ({ ...g, trailer: { hls: g.trailer.hls, thumbnail: g.trailer.thumbnail } }));
    await renderFeedScreen({ catalog: hlsOnly });
    expect(await screen.findByText(copy.webPlaybackSoon)).toBeTruthy();
    await fireEvent.press(screen.getByText('RPG'));
    expect(screen.getByText(copy.webPlaybackSoon)).toBeTruthy();
    expect(screen.queryByText(copy.noMatches)).toBeNull();
  });

  test('with web-playable trailers an empty filter still shows the filter message', async () => {
    await renderFeedScreen({ catalog: catalogWithoutUpcoming });
    await fireEvent.press(await screen.findByText(copy.chips.upcoming));
    expect(screen.getByText(copy.noMatches)).toBeTruthy();
    expect(screen.queryByText(copy.webPlaybackSoon)).toBeNull();
  });
});

describe('cart header', () => {
  afterEach(() => jest.useRealTimers());

  test('shows the cart count after a double tap and navigates to cart and settings', async () => {
    await renderFeedScreen({ catalog: catalogWithoutUpcoming });
    await screen.findByText(copy.chips.all);
    expect(screen.queryByText('1')).toBeNull();
    await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
    jest.useFakeTimers();
    const [first] = screen.getAllByTestId('trailer-item');
    await fireEvent.press(first);
    await fireEvent.press(first);
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByLabelText(`${copy.cart} (1)`)).toBeTruthy();
    // The overlay button now offers to remove the game.
    expect(screen.getAllByLabelText(copy.removeFromCart)).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText(`${copy.cart} (1)`));
    expect(mockPush).toHaveBeenCalledWith('/cart');
    await fireEvent.press(screen.getByLabelText(copy.settings));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });

  test('without items the cart has no badge', async () => {
    await renderFeedScreen({ catalog: catalogWithoutUpcoming });
    await screen.findByText(copy.chips.all);
    expect(screen.getByRole('button', { name: copy.cart })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });
});

describe('tap to pause', () => {
  afterEach(() => jest.useRealTimers());

  async function renderLaidOutFeed() {
    await renderFeedScreen({ catalog: catalogWithoutUpcoming });
    await screen.findByText(copy.chips.all);
    await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
    jest.useFakeTimers();
  }
  const tapOnce = async () => {
    await fireEvent.press(screen.getAllByTestId('trailer-item')[0]);
    await act(async () => { jest.advanceTimersByTime(300); });
  };

  test('pausing then swiping starts the next trailer playing', async () => {
    await renderLaidOutFeed();
    const [first, second] = players;
    expect(first.playing).toBe(true);
    await tapOnce();
    expect(first.playing).toBe(false);
    expect(screen.getByTestId('play-icon')).toBeTruthy();
    await fireEvent(screen.getByTestId('feed-pager'), 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: 800 } } });
    expect(second.playing).toBe(true);
    expect(screen.queryByTestId('play-icon')).toBeNull();
  });

  test('a second tap resumes the same trailer', async () => {
    await renderLaidOutFeed();
    await tapOnce();
    await tapOnce();
    expect(players[0].playing).toBe(true);
    expect(screen.queryByTestId('play-icon')).toBeNull();
  });

  test('time paused does not count as watching', async () => {
    const pause = jest.spyOn(ViewTracker.prototype, 'pause');
    const resume = jest.spyOn(ViewTracker.prototype, 'resume');
    await renderLaidOutFeed();
    pause.mockClear();
    resume.mockClear();
    await tapOnce();
    expect(pause).toHaveBeenCalled();
    await tapOnce();
    expect(resume).toHaveBeenCalled();
    pause.mockRestore();
    resume.mockRestore();
  });
});
