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
