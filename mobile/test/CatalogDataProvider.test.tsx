import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { CatalogDataProvider, useCatalog } from '../src/data/CatalogDataProvider';
import { catalog, fakeFetch, memoryStore, pricesEs, pricesUs } from './helpers';

function Currency() {
  const state = useCatalog();
  return <Text>{state.status === 'ready' ? state.data.prices.currency : state.status}</Text>;
}

test('loads the prices of the region it is given', async () => {
  const urls: string[] = [];
  const routes = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs, '/prices/us.json': pricesUs });
  const fetchFn = ((input: Parameters<typeof fetch>[0], init?: RequestInit) => { urls.push(String(input)); return routes(input, init); }) as typeof fetch;
  await render(
    <CatalogDataProvider region="es" deps={{ fetchFn, store: memoryStore() }}>
      <Currency />
    </CatalogDataProvider>,
  );
  expect(await screen.findByText('EUR')).toBeTruthy();
  expect(urls).toContainEqual(expect.stringMatching(/\/prices\/es\.json$/));
});

test('retries by itself when the network returns after an error', async () => {
  const { NetworkProvider } = require('../src/net/NetworkProvider') as typeof import('../src/net/NetworkProvider');
  let cb: ((s: { isConnected: boolean; isInternetReachable: boolean }) => void) | null = null;
  const source = { subscribe: (fn: typeof cb) => { cb = fn; return () => {}; }, refresh: async () => {} };
  let up = false;
  const routes = fakeFetch({ '/catalog.json': catalog, '/prices/us.json': pricesUs });
  const fetchFn = ((i: Parameters<typeof fetch>[0], init?: RequestInit) => (up ? routes(i, init) : Promise.reject(new Error('offline')))) as typeof fetch;
  await render(
    <NetworkProvider source={source as never}>
      <CatalogDataProvider region="us" deps={{ fetchFn, store: memoryStore() }}><Currency /></CatalogDataProvider>
    </NetworkProvider>,
  );
  expect(await screen.findByText('error')).toBeTruthy();
  up = true;
  const { act } = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  await act(async () => { cb?.({ isConnected: false, isInternetReachable: false }); cb?.({ isConnected: true, isInternetReachable: true }); });
  expect(await screen.findByText('USD')).toBeTruthy();
});

test('with a cached catalog and a failed refresh, the network returning refreshes in place without unmounting', async () => {
  const { NetworkProvider } = require('../src/net/NetworkProvider') as typeof import('../src/net/NetworkProvider');
  const { act } = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  const { useEffect } = require('react') as typeof import('react');
  let cb: ((s: { isConnected: boolean; isInternetReachable: boolean }) => void) | null = null;
  const source = { subscribe: (fn: typeof cb) => { cb = fn; return () => {}; }, refresh: async () => {} };
  const store = memoryStore();
  const { fetchFresh } = require('../src/data/catalogClient') as typeof import('../src/data/catalogClient');
  await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs }), store, 'es');

  let up = false;
  const routes = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': { ...pricesEs, currency: 'GBP' } });
  const fetchFn = ((i: Parameters<typeof fetch>[0], init?: RequestInit) => (up ? routes(i, init) : Promise.reject(new Error('offline')))) as typeof fetch;
  const events: string[] = [];
  function Lifecycle() { useEffect(() => { events.push('mount'); return () => { events.push('unmount'); }; }, []); return <Currency />; }
  await render(
    <NetworkProvider source={source as never}>
      <CatalogDataProvider region="es" deps={{ fetchFn, store }}><Lifecycle /></CatalogDataProvider>
    </NetworkProvider>,
  );
  expect(await screen.findByText('EUR')).toBeTruthy();
  await act(async () => {});
  up = true;
  await act(async () => { cb?.({ isConnected: false, isInternetReachable: false }); cb?.({ isConnected: true, isInternetReachable: true }); });
  expect(await screen.findByText('GBP')).toBeTruthy();
  expect(events).toEqual(['mount']);
});
