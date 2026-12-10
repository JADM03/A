import type { Catalog, CatalogGame, PriceEntry, RegionPrices } from '@shared/catalog';
import type { KeyValueStore } from '../src/data/catalogClient';

export function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => { map.set(k, v); },
    removeItem: async (k) => { map.delete(k); },
  };
}

export function fakeFetch(routes: Record<string, unknown>): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = Object.keys(routes).find((p) => url.endsWith(p));
    if (path === undefined) return { ok: false, status: 404, json: async () => ({}) } as Response;
    return { ok: true, status: 200, json: async () => routes[path] } as Response;
  }) as typeof fetch;
}

export const catalog: Catalog = { version: 1, generatedAt: '2026-12-10T00:00:00Z', games: [] };
export const pricesEs: RegionPrices = { version: 1, region: 'es', currency: 'EUR', generatedAt: '2026-12-10T00:00:00Z', prices: {} };
export const pricesUs: RegionPrices = { version: 1, region: 'us', currency: 'USD', generatedAt: '2026-12-10T00:00:00Z', prices: {} };

export function game(overrides: Partial<CatalogGame> = {}): CatalogGame {
  return {
    appid: 1, name: 'Game', genres: [], categories: [], releaseDate: null, releaseDateRaw: '',
    comingSoon: false, reviewCount: 100, isFree: false, groups: [], quality: 'ok',
    trailer: { hls: 'h', mp4: 'm', thumbnail: 't' }, headerImage: '',
    ...overrides,
  };
}

export function prices(map: Record<number, PriceEntry>, currency = 'EUR'): RegionPrices {
  return {
    version: 1, region: 'es', currency, generatedAt: '2026-12-10T00:00:00Z',
    prices: Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v])),
  };
}
