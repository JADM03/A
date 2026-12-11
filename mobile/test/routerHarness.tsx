import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { CatalogGame, RegionPrices } from '@shared/catalog';
import CategoryScreen from '../app/category/[key]';
import Index from '../app/index';
import SearchScreen from '../app/search';
import GameDetails from '../app/game/[appid]';
import { CartProvider } from '../src/cart/CartProvider';
import { SaveActionProvider } from '../src/components/FolderSheet';
import { ToastProvider } from '../src/components/Toast';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { MuteProvider } from '../src/feed/MuteProvider';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { SavedProvider } from '../src/saved/SavedProvider';
import { SettingsProvider } from '../src/settings/SettingsProvider';
import { catalog, prices } from './fixtures';
import { enSettings, fakeFetch, memoryStore } from './helpers';
import type { KeyValueStore } from '../src/data/catalogClient';

const pricesUs: RegionPrices = { ...prices, region: 'us', currency: 'USD' };

/** Renders the real router (index, search, category, game) inside the app providers, English and in memory. */
export function renderApp(initialUrl: string, { games = catalog, profileStore = memoryStore(), failFetch = false }: { games?: CatalogGame[]; profileStore?: KeyValueStore; failFetch?: boolean } = {}) {
  const routes = { '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games }, '/prices/us.json': pricesUs };
  const fetchFn = failFetch ? fakeFetch({}) : fakeFetch(routes);
  const catalogStore = memoryStore();
  const settingsStore = memoryStore();
  const cartStore = memoryStore();
  const savedStore = memoryStore();
  function Layout() {
    return (
      <SettingsProvider initial={enSettings} store={settingsStore}>
        <CatalogDataProvider region="us" deps={{ fetchFn, store: catalogStore }}>
          <ProfileProvider store={profileStore}>
            <CartProvider store={cartStore}>
              <SavedProvider store={savedStore}>
                <MuteProvider>
                  <ToastProvider>
                    <SaveActionProvider>
                      <Stack screenOptions={{ headerShown: false }} />
                    </SaveActionProvider>
                  </ToastProvider>
                </MuteProvider>
              </SavedProvider>
            </CartProvider>
          </ProfileProvider>
        </CatalogDataProvider>
      </SettingsProvider>
    );
  }
  return renderRouter(
    { _layout: Layout, index: Index, search: SearchScreen, 'category/[key]': CategoryScreen, 'game/[appid]': GameDetails },
    { initialUrl },
  );
}
