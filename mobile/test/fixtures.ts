import type { CatalogGame, PriceEntry, RegionPrices } from '@shared/catalog';
import { emptyProfile } from '../src/feed/profile';
import type { BatchInput } from '../src/feed/ranking';
import { game, prices as priceMap } from './helpers';

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function range(start: number, count: number, make: (appid: number) => Partial<CatalogGame>): CatalogGame[] {
  return Array.from({ length: count }, (_, i) => {
    const appid = start + i;
    return game({ appid, name: `Game ${appid}`, trailer: { hls: `h${appid}`, mp4: `m${appid}`, thumbnail: `t${appid}` }, ...make(appid) });
  });
}

const fresh = range(1000, 60, () => ({ genres: ['Action'], groups: ['new'] }));
const onSale = range(2000, 60, () => ({ genres: ['Action'], groups: ['sale'] }));
const upcoming = range(3000, 30, () => ({ genres: ['Action'], groups: ['upcoming'], comingSoon: true }));
const unreviewed = range(4000, 30, () => ({ genres: ['Puzzle'], groups: ['new'], quality: 'new-unreviewed' }));
const rpg = range(5000, 50, () => ({ genres: ['RPG'], groups: ['new'] }));

export const catalog: CatalogGame[] = [...fresh, ...onSale, ...upcoming, ...unreviewed, ...rpg];
export const coldCatalog: CatalogGame[] = catalog.filter((g) => !g.genres.includes('RPG'));

const entry = (discountPercent: number): PriceEntry => ({
  initial: 2000, final: Math.round(2000 * (1 - discountPercent / 100)), discountPercent, formatted: '20,00€',
});

export const prices: RegionPrices = priceMap(Object.fromEntries(
  catalog.filter((g) => !g.comingSoon).map((g) => [g.appid, entry(g.groups.includes('sale') ? 50 : 0)]),
));

export const base: BatchInput = {
  games: catalog, prices, profile: emptyProfile(), filter: { kind: 'all' }, platform: 'native',
  shown: [], rng: seeded(42),
};
