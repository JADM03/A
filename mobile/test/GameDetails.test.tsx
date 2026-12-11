import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithSettings as render } from './helpers';
import type { RegionPrices } from '@shared/catalog';
import GameDetails from '../app/game/[appid]';
import { en as copy } from '../src/i18n/strings';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { game, fakeFetch, memoryStore } from './helpers';

const mockBack = jest.fn();
let mockAppid = '10';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ appid: mockAppid }),
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));

const games = [
  game({ appid: 10, name: 'Released', genres: ['RPG'], categories: ['Single-player'], releaseDateRaw: '3 Mar, 2026', reviewCount: 1234 }),
  game({ appid: 11, name: 'Upcoming', comingSoon: true, releaseDateRaw: 'Q2 2027', reviewCount: 0 }),
];
const pricesUs: RegionPrices = {
  version: 1, region: 'us', currency: 'USD', generatedAt: '2026-12-10T00:00:00Z',
  prices: { '10': { initial: 2000, final: 1500, discountPercent: 25, formatted: '$15.00' } },
};

function renderDetails() {
  const fetchFn = fakeFetch({ '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games }, '/prices/us.json': pricesUs });
  return render(
    <CatalogDataProvider region="us" deps={{ fetchFn, store: memoryStore() }}>
      <GameDetails />
    </CatalogDataProvider>,
  );
}

beforeEach(() => mockBack.mockClear());

test('shows the game with price, genres, categories, date and reviews', async () => {
  mockAppid = '10';
  await renderDetails();
  expect(await screen.findByText('Released')).toBeTruthy();
  expect(screen.getByText('$15.00')).toBeTruthy();
  expect(screen.getByText('-25%')).toBeTruthy();
  expect(screen.getByText('RPG')).toBeTruthy();
  expect(screen.getByText('Single-player')).toBeTruthy();
  expect(screen.getByText(/3 Mar, 2026/)).toBeTruthy();
  expect(screen.getByText(copy.reviews(1234))).toBeTruthy();
});

test('upcoming games hide the review count', async () => {
  mockAppid = '11';
  await renderDetails();
  expect(await screen.findByText('Upcoming')).toBeTruthy();
  expect(screen.getByText(copy.comingSoon)).toBeTruthy();
  expect(screen.queryByText(copy.reviews(0))).toBeNull();
});

test('unknown appid shows not found with a way back', async () => {
  mockAppid = '999';
  await renderDetails();
  expect(await screen.findByText(copy.notFound)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(mockBack).toHaveBeenCalled();
});

test('the details button adds the game to the cart and then shows it is in the cart', async () => {
  mockAppid = '10';
  await renderDetails();
  await fireEvent.press(await screen.findByLabelText(copy.addToCart));
  expect(screen.getByLabelText(copy.inCart)).toBeTruthy();
  expect(screen.queryByLabelText(copy.addToCart)).toBeNull();
});

test('has Add to cart and Save buttons', async () => {
  mockAppid = '10';
  await renderDetails();
  expect(await screen.findByLabelText(copy.addToCart)).toBeTruthy();
  const save = screen.getByLabelText(copy.save);
  await fireEvent.press(save);
  expect(screen.getByLabelText(copy.saved)).toBeTruthy();
  expect(screen.getByText(copy.chooseFolder)).toBeTruthy();
});
