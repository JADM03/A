import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Localization from 'expo-localization';
import { Pressable, Text } from 'react-native';
import { CatalogDataProvider, useCatalog } from '../src/data/CatalogDataProvider';
import { SettingsProvider, useCopy, useSettings } from '../src/settings/SettingsProvider';
import { catalog, enSettings, fakeFetch, memoryStore, pricesEs, pricesUs } from './helpers';
import type { RegionPrices } from '@shared/catalog';

afterEach(() => jest.restoreAllMocks());

const pricesMx: RegionPrices = { ...pricesUs, region: 'mx', currency: 'MXN' };

function Catalog() {
  const state = useCatalog();
  return <Text>{state.status === 'ready' ? state.data.prices.currency : state.status}</Text>;
}
function App() {
  const { settings, setRegion } = useSettings();
  return (
    <CatalogDataProvider region={settings.region} deps={{ fetchFn, store: memoryStore() }}>
      <Pressable onPress={() => setRegion('mx')}><Text>pick-mx</Text></Pressable>
      <Catalog />
    </CatalogDataProvider>
  );
}
let urls: string[] = [];
let fetchFn: typeof fetch;
beforeEach(() => {
  urls = [];
  const routes = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs, '/prices/us.json': pricesUs, '/prices/mx.json': pricesMx });
  fetchFn = ((input: Parameters<typeof fetch>[0], init?: RequestInit) => { urls.push(String(input)); return routes(input, init); }) as typeof fetch;
});

test('a phone in Spain with an English (US) locale loads Spanish prices', async () => {
  jest.spyOn(Localization, 'getCalendars').mockReturnValue([
    { calendar: null, uses24hourClock: true, firstWeekday: 1, timeZone: 'Europe/Madrid' },
  ]);
  jest.spyOn(Localization, 'getLocales').mockReturnValue([{ ...Localization.getLocales()[0], regionCode: 'US', languageCode: 'en' }]);
  await render(<SettingsProvider store={memoryStore()}><App /></SettingsProvider>);
  expect(await screen.findByText('EUR')).toBeTruthy();
  expect(urls).toContainEqual(expect.stringMatching(/\/prices\/es\.json$/));
  expect(urls.some((u) => u.endsWith('/prices/us.json'))).toBe(false);
});

test('setRegion persists, marks it chosen and changes the catalog prices region', async () => {
  const store = memoryStore();
  await render(<SettingsProvider store={store} initial={enSettings}><App /></SettingsProvider>);
  expect(await screen.findByText('USD')).toBeTruthy();
  await fireEvent.press(screen.getByText('pick-mx'));
  expect(await screen.findByText('MXN')).toBeTruthy();
  expect(urls).toContainEqual(expect.stringMatching(/\/prices\/mx\.json$/));
  expect(JSON.parse((await store.getItem('settings:v1'))!)).toEqual({ version: 1, region: 'mx', language: 'en', regionChosen: true });
});

test('a stored chosen region is used from the first render and never replaced by the detected one', async () => {
  jest.spyOn(Localization, 'getCalendars').mockReturnValue([
    { calendar: null, uses24hourClock: true, firstWeekday: 1, timeZone: 'Europe/Madrid' },
  ]);
  const store = memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'mx', language: 'en', regionChosen: true }) });
  await render(<SettingsProvider store={store}><App /></SettingsProvider>);
  expect(await screen.findByText('MXN')).toBeTruthy();
  expect(urls.some((u) => u.endsWith('/prices/es.json'))).toBe(false);
  expect(JSON.parse((await store.getItem('settings:v1'))!).region).toBe('mx');
});

test('nothing is saved until the user changes a setting', async () => {
  const store = memoryStore();
  const setItem = jest.spyOn(store, 'setItem');
  await render(<SettingsProvider store={store} initial={enSettings}><Text>child</Text></SettingsProvider>);
  expect(await screen.findByText('child')).toBeTruthy();
  expect(setItem).not.toHaveBeenCalled();
});

function Retry() {
  const copy = useCopy();
  const { setLanguage } = useSettings();
  return <Pressable onPress={() => setLanguage('es')}><Text>{copy.retry}</Text></Pressable>;
}

test('setLanguage switches useCopy() and is persisted', async () => {
  const store = memoryStore();
  await render(<SettingsProvider store={store} initial={enSettings}><Retry /></SettingsProvider>);
  await fireEvent.press(await screen.findByText('Retry'));
  expect(screen.getByText('Reintentar')).toBeTruthy();
  expect(JSON.parse((await store.getItem('settings:v1'))!).language).toBe('es');
});
