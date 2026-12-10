import type { Catalog, RegionPrices } from '@shared/catalog';
import type { RegionCode } from '@shared/regions';
import { DATA_BASE_URL } from '../config';

export interface KeyValueStore {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
}
export interface CatalogData { catalog: Catalog; prices: RegionPrices; region: RegionCode; fromCache: boolean }
export class CatalogFormatError extends Error {}

const CATALOG_KEY = 'catalog:v1';
const pricesKey = (region: RegionCode) => `prices:v1:${region}`;

function isCatalog(v: unknown): v is Catalog {
  const c = v as Catalog | null;
  return !!c && typeof c === 'object' && c.version === 1 && Array.isArray(c.games);
}
function isPrices(v: unknown): v is RegionPrices {
  const p = v as RegionPrices | null;
  return !!p && typeof p === 'object' && p.version === 1 && typeof p.currency === 'string'
    && !!p.prices && typeof p.prices === 'object' && !Array.isArray(p.prices);
}

async function readJson(store: KeyValueStore, key: string): Promise<unknown> {
  const raw = await store.getItem(key);
  if (raw === null) return undefined;
  try { return JSON.parse(raw); } catch { return null; }
}

async function discard(store: KeyValueStore, regions: RegionCode[]): Promise<void> {
  await Promise.all([CATALOG_KEY, ...regions.map(pricesKey)].map((k) => store.removeItem(k)));
}

export async function loadCached(store: KeyValueStore, region: RegionCode): Promise<CatalogData | null> {
  const regions: RegionCode[] = region === 'us' ? ['us'] : [region, 'us'];
  const catalog = await readJson(store, CATALOG_KEY);
  if (catalog === undefined) return null;
  if (!isCatalog(catalog)) { await discard(store, regions); return null; }
  for (const r of regions) {
    const prices = await readJson(store, pricesKey(r));
    if (prices === undefined) continue;
    if (!isPrices(prices)) { await discard(store, regions); return null; }
    return { catalog, prices, region: r, fromCache: true };
  }
  return null;
}

export async function fetchFresh(
  fetchFn: typeof fetch, store: KeyValueStore, region: RegionCode, baseUrl: string = DATA_BASE_URL,
): Promise<CatalogData> {
  const catalogRes = await fetchFn(`${baseUrl}/catalog.json`);
  if (!catalogRes.ok) throw new Error(`catalog.json: HTTP ${catalogRes.status}`);
  const catalog = await catalogRes.json();
  if (!isCatalog(catalog)) throw new CatalogFormatError('Unsupported catalog format');

  let actual = region;
  let pricesRes = await fetchFn(`${baseUrl}/prices/${region}.json`);
  if (!pricesRes.ok && region !== 'us') {
    actual = 'us';
    pricesRes = await fetchFn(`${baseUrl}/prices/us.json`);
  }
  if (!pricesRes.ok) throw new Error(`prices/${actual}.json: HTTP ${pricesRes.status}`);
  const prices = await pricesRes.json();
  if (!isPrices(prices)) throw new CatalogFormatError('Unsupported prices format');

  try {
    await store.setItem(CATALOG_KEY, JSON.stringify(catalog));
    await store.setItem(pricesKey(actual), JSON.stringify(prices));
  } catch {
    // Caching is best-effort; never leave a mismatched catalog/prices pair behind.
    await Promise.all([CATALOG_KEY, pricesKey(actual)].map((k) => store.removeItem(k).catch(() => {})));
  }
  return { catalog, prices, region: actual, fromCache: false };
}
