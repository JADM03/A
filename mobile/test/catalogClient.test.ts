import { CatalogFormatError, fetchFresh, loadCached } from '../src/data/catalogClient';
import { catalog, fakeFetch, memoryStore, pricesEs, pricesUs } from './helpers';

test('fetchFresh returns and caches catalog and region prices', async () => {
  const store = memoryStore();
  const d = await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs }), store, 'es');
  expect(d).toMatchObject({ region: 'es', fromCache: false });
  expect(await loadCached(store, 'es')).toMatchObject({ region: 'es', fromCache: true });
});
test('missing region file falls back to us prices', async () => {
  const d = await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/us.json': pricesUs }), memoryStore(), 'es');
  expect(d.region).toBe('us');
  expect(d.prices.currency).toBe('USD');
});
test('unknown catalog version is rejected', async () => {
  await expect(fetchFresh(fakeFetch({ '/catalog.json': { ...catalog, version: 2 }, '/prices/es.json': pricesEs }), memoryStore(), 'es'))
    .rejects.toBeInstanceOf(CatalogFormatError);
});
test('corrupted cache is discarded', async () => {
  const store = memoryStore({ 'catalog:v1': '{bad', 'prices:v1:es': JSON.stringify(pricesEs) });
  expect(await loadCached(store, 'es')).toBeNull();
  expect(await store.getItem('catalog:v1')).toBeNull();
});
test('cache write failure still returns fresh data and leaves no partial cache', async () => {
  const inner = memoryStore();
  const store = { ...inner, setItem: jest.fn().mockRejectedValue(new Error('quota')) };
  const d = await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs }), store, 'es');
  expect(d).toMatchObject({ region: 'es', fromCache: false });
  expect(await store.getItem('catalog:v1')).toBeNull();
  expect(await store.getItem('prices:v1:es')).toBeNull();
});
