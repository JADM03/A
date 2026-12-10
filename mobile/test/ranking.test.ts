import type { CatalogGame, PriceEntry } from '@shared/catalog';
import { isEligible, isOnSale } from '../src/feed/eligibility';
import { emptyProfile } from '../src/feed/profile';
import { buildBatch } from '../src/feed/ranking';
import { base, catalog, coldCatalog, prices, seeded } from './fixtures';
import { game, prices as priceMap } from './helpers';

const SEEDS = Array.from({ length: 25 }, (_, k) => k + 1);
const warmProfile = { ...emptyProfile(), weights: { RPG: 5 }, signalCount: 20 };

test('cold start: 40/40/20 mix plus 2 unreviewed', () => {
  const b = buildBatch({ ...base, rng: seeded(42), profile: emptyProfile(), games: coldCatalog });
  expect(b).toHaveLength(20);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
  const ok = b.filter(g => g.quality === 'ok');
  expect(ok.filter(g => g.groups.includes('new'))).toHaveLength(7);
  expect(ok.filter(g => isOnSale(g, prices))).toHaveLength(7);
  expect(ok.filter(g => g.comingSoon)).toHaveLength(4);
});
test('warm: exploits liked genre, keeps exploration and unreviewed quota', () => {
  const b = buildBatch({ ...base, rng: seeded(42), profile: warmProfile });
  expect(b.filter(g => g.genres.includes('RPG'))).toHaveLength(16);
  expect(b.filter(g => g.quality === 'ok' && !g.genres.includes('RPG'))).toHaveLength(2);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
});
test('genre filter keeps only that genre', () => {
  const b = buildBatch({ ...base, rng: seeded(42), filter: { kind: 'genre', genre: 'RPG' } });
  expect(b.length).toBeGreaterThan(0);
  expect(b.every(g => g.genres.includes('RPG'))).toBe(true);
});
test('no duplicates, nothing ineligible, nothing already shown while fresh remain', () => {
  const shown = catalog.slice(0, 40).map(g => g.appid);
  const b = buildBatch({ ...base, rng: seeded(42), shown });
  expect(new Set(b.map(g => g.appid)).size).toBe(b.length);
  expect(b.some(g => shown.includes(g.appid))).toBe(false);
  expect(b.every(g => isEligible(g, prices, 'native'))).toBe(true);
});
test('everything seen: recycles instead of ending', () => {
  const few = catalog.slice(0, 5);
  const profile = { ...emptyProfile(), seen: few.map(g => g.appid) };
  expect(buildBatch({ ...base, rng: seeded(42), games: few, profile, shown: few.map(g => g.appid) })).toHaveLength(5);
});
test('filter with no matches returns an empty batch', () => {
  expect(buildBatch({ ...base, rng: seeded(42), filter: { kind: 'genre', genre: 'Racing' } })).toEqual([]);
});

test('warm: explore never takes unreviewed games, even when they are the only cold "new" ones', () => {
  // No ok 'new' game scores <= 0 here: the only cold 'new' candidates are unreviewed.
  const games = catalog.filter(g => g.genres.includes('RPG') || g.quality === 'new-unreviewed' || isOnSale(g, prices));
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), games, profile: warmProfile });
    expect(b).toHaveLength(20);
    expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
    expect(b.filter(g => g.quality === 'ok' && !g.genres.includes('RPG')).every(g => isOnSale(g, prices))).toBe(true);
  }
});
test('warm: exploration prefers the "new" group', () => {
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), profile: warmProfile });
    const explore = b.filter(g => g.quality === 'ok' && !g.genres.includes('RPG'));
    expect(explore).toHaveLength(2);
    expect(explore.every(g => g.groups.includes('new'))).toBe(true);
  }
});
test('explore and unreviewed games are spread through the batch', () => {
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), profile: warmProfile });
    const positions = b.flatMap((g, i) => (g.genres.includes('RPG') ? [] : [i]));
    expect(positions).toEqual([4, 8, 12, 16]);
  }
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), games: coldCatalog });
    const positions = b.flatMap((g, i) => (g.quality === 'new-unreviewed' ? [i] : []));
    expect(positions).toEqual([6, 13]);
  }
});
test('recycling uses seen games before shown ones, oldest seen first', () => {
  const games = catalog.slice(0, 40);
  const ids = games.map(g => g.appid);
  const shown = ids.slice(0, 10);
  const seen = ids.slice(10).reverse(); // oldest first: ids[39] ... ids[10]
  const many = buildBatch({ ...base, rng: seeded(7), games, profile: { ...emptyProfile(), seen }, shown });
  expect(many.map(g => g.appid).sort()).toEqual(seen.slice(0, 20).sort());

  const some = games.slice(0, 25);
  const seenSome = ids.slice(10, 25).reverse();
  const b = buildBatch({ ...base, rng: seeded(7), games: some, profile: { ...emptyProfile(), seen: seenSome }, shown });
  expect(b.map(g => g.appid).sort()).toEqual([...seenSome, ...shown.slice(0, 5)].sort());
});
test('the first game of a batch is never the last one shown', () => {
  const few = catalog.slice(0, 5);
  const shown = few.map(g => g.appid);
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), games: few, shown });
    expect(b).toHaveLength(5);
    expect(b[0].appid).not.toBe(shown[shown.length - 1]);
  }
});
test('recycled ok games are preferred over unreviewed ones beyond their quota', () => {
  const indie = (appid: number, quality: CatalogGame['quality']) =>
    game({ appid, genres: ['Indie'], groups: ['new'], quality, trailer: { hls: `h${appid}`, mp4: `m${appid}`, thumbnail: 't' } });
  const unreviewed = Array.from({ length: 18 }, (_, i) => indie(6000 + i, 'new-unreviewed'));
  const freshOk = [indie(7000, 'ok'), indie(7001, 'ok')];
  const seenOk = Array.from({ length: 20 }, (_, i) => indie(7100 + i, 'ok'));
  const games = [...catalog, ...unreviewed, ...freshOk, ...seenOk];
  const entry: PriceEntry = { initial: 1000, final: 1000, discountPercent: 0, formatted: '10,00€' };
  const indiePrices = priceMap({ ...prices.prices, ...Object.fromEntries([...unreviewed, ...freshOk, ...seenOk].map(g => [g.appid, entry])) });
  const profile = { ...emptyProfile(), seen: seenOk.map(g => g.appid) };
  for (const k of SEEDS) {
    const b = buildBatch({ ...base, rng: seeded(k), games, prices: indiePrices, profile, filter: { kind: 'genre', genre: 'Indie' } });
    expect(b).toHaveLength(20);
    expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
    expect(b.filter(g => freshOk.includes(g))).toHaveLength(2);
  }
});
