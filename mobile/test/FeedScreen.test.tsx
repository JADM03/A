import { fireEvent, render, screen } from '@testing-library/react-native';
import type { CatalogGame, RegionPrices } from '@shared/catalog';
import Index from '../app/index';
import { copy } from '../src/copy';
import type { KeyValueStore } from '../src/data/catalogClient';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { catalog, prices, seeded } from './fixtures';
import { fakeFetch, memoryStore } from './helpers';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const catalogWithoutUpcoming = catalog.filter((g) => !g.comingSoon);
const pricesUs: RegionPrices = { ...prices, region: 'us', currency: 'USD' };

function renderFeedScreen({ catalog: games, fetchFn, profileStore = memoryStore() }: { catalog: CatalogGame[]; fetchFn?: typeof fetch; profileStore?: KeyValueStore }) {
  const routes = { '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games }, '/prices/us.json': pricesUs };
  return render(
    <CatalogDataProvider region="us" deps={{ fetchFn: fetchFn ?? fakeFetch(routes), store: memoryStore() }}>
      <ProfileProvider store={profileStore}>
        <Index />
      </ProfileProvider>
    </CatalogDataProvider>,
  );
}

let random: jest.SpyInstance;
beforeEach(() => { random = jest.spyOn(Math, 'random').mockImplementation(seeded(7)); });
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
