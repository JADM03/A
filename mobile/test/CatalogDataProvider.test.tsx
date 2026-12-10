import { render, screen } from '@testing-library/react-native';
import * as Localization from 'expo-localization';
import { Text } from 'react-native';
import { CatalogDataProvider, useCatalog } from '../src/data/CatalogDataProvider';
import { catalog, fakeFetch, memoryStore, pricesEs, pricesUs } from './helpers';

afterEach(() => jest.restoreAllMocks());

function Currency() {
  const state = useCatalog();
  return <Text>{state.status === 'ready' ? state.data.prices.currency : state.status}</Text>;
}

test('a phone in Spain with an English (US) locale loads Spanish prices', async () => {
  jest.spyOn(Localization, 'getCalendars').mockReturnValue([
    { calendar: null, uses24hourClock: true, firstWeekday: 1, timeZone: 'Europe/Madrid' },
  ]);
  jest.spyOn(Localization, 'getLocales').mockReturnValue([{ ...Localization.getLocales()[0], regionCode: 'US' }]);
  const urls: string[] = [];
  const routes = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs, '/prices/us.json': pricesUs });
  const fetchFn = ((input: Parameters<typeof fetch>[0], init?: RequestInit) => { urls.push(String(input)); return routes(input, init); }) as typeof fetch;
  await render(
    <CatalogDataProvider deps={{ fetchFn, store: memoryStore() }}>
      <Currency />
    </CatalogDataProvider>,
  );
  expect(await screen.findByText('EUR')).toBeTruthy();
  expect(urls).toContainEqual(expect.stringMatching(/\/prices\/es\.json$/));
});
