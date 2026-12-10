import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useCatalogData } from '../src/data/useCatalogData';
import { catalog, fakeFetch, memoryStore, pricesEs } from './helpers';

test('offline first launch shows error, retry recovers', async () => {
  let online = false;
  const ok = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs });
  const fetchFn = ((...a: Parameters<typeof fetch>) => online ? ok(...a) : Promise.reject(new TypeError('Network request failed'))) as typeof fetch;
  const { result } = await renderHook(() => useCatalogData('es', { fetchFn, store: memoryStore() }));
  await waitFor(() => expect(result.current.status).toBe('error'));
  online = true;
  await act(async () => { result.current.retry(); });
  await waitFor(() => expect(result.current.status).toBe('ready'));
});
test('offline with cache opens from cache', async () => {
  const store = memoryStore({ 'catalog:v1': JSON.stringify(catalog), 'prices:v1:es': JSON.stringify(pricesEs) });
  const { result } = await renderHook(() => useCatalogData('es', { fetchFn: () => Promise.reject(new TypeError('offline')), store }));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.status === 'ready' && result.current.data.fromCache).toBe(true);
});
