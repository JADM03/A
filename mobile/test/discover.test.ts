import type { CatalogGame } from '@shared/catalog';
import { buildDiscoverQueue, currentGame, DISCOVER_SIZE, type DiscoverQueue } from '../src/feed/discover';
import { loadDiscover, saveDiscover } from '../src/feed/discoverStore';
import { buildCategories } from '../src/feed/filters';
import { emptyProfile, type Profile } from '../src/feed/profile';
import { buildBatch } from '../src/feed/ranking';
import { search } from '../src/feed/search';
import { base, seeded } from './fixtures';
import { game, memoryStore, prices } from './helpers';

const free = (appid: number, genres: string[] = [], extra: Partial<CatalogGame> = {}) =>
  game({ appid, name: `G${appid}`, isFree: true, genres, ...extra });
const profileWith = (weights: Record<string, number>, extra: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), weights, ...extra });
const build = (games: CatalogGame[], profile: Profile, rng = seeded(1), size?: number) =>
  buildDiscoverQueue({ games, prices: prices({}), platform: 'native', profile, rng, size });

test('picks only games with score <= 0, not seen, not hidden', () => {
  const cold = Array.from({ length: 15 }, (_, i) => free(i + 1, ['B']));
  const games = [...cold, free(100, ['A']), game({ appid: 101, genres: ['B'] })];
  const q = build(games, profileWith({ A: 4, B: -1 }, { seen: [3], hidden: [4] }));
  expect(q).toHaveLength(DISCOVER_SIZE);
  expect(DISCOVER_SIZE).toBe(12);
  for (const id of [3, 4, 100, 101]) expect(q).not.toContain(id);
  expect(new Set(q).size).toBe(12);
});

test('orders by ascending score', () => {
  const games = [free(1, ['Z']), free(2, ['Y']), free(3, ['X'])];
  expect(build(games, profileWith({ Z: 0, Y: -3, X: -1 }))).toEqual([2, 3, 1]);
});

test('tops up with the next lowest scores when fewer than 12', () => {
  const cold = Array.from({ length: 5 }, (_, i) => free(i + 1, ['Cold']));
  const warm = Array.from({ length: 10 }, (_, i) => free(100 + i, [`W${i}`]));
  const weights: Record<string, number> = { Cold: -1 };
  warm.forEach((g, i) => { weights[`W${i}`] = i + 1; });
  const q = build([...warm, ...cold], profileWith(weights));
  expect(q).toHaveLength(12);
  expect(q.slice(0, 5).sort()).toEqual([1, 2, 3, 4, 5]);
  expect(q.slice(5)).toEqual([100, 101, 102, 103, 104, 105, 106]);
});

test('ties are shuffled with rng', () => {
  const games = Array.from({ length: 8 }, (_, i) => free(i + 1, ['T']));
  const profile = profileWith({ T: 0 });
  const a = build(games, profile, seeded(1));
  const b = build(games, profile, seeded(2));
  expect([...a].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(a).not.toEqual(b);
  expect(build(games, profile, seeded(1))).toEqual(a);
});

test('returns [] when nothing is left', () => {
  expect(build([], emptyProfile())).toEqual([]);
  expect(build([free(1), free(2)], { ...emptyProfile(), seen: [1], hidden: [2] })).toEqual([]);
});

const cg = (q: DiscoverQueue, byId: Map<number, CatalogGame>, p = prices({})) => currentGame(q, byId, p, 'native');

test('currentGame skips games no longer for sale in the region and reaches the end when none remain', () => {
  const g1 = free(1);
  const g2 = game({ appid: 2 }); // paid and not listed in this region
  const g3 = free(3);
  const byId = new Map([g1, g2, g3].map((g) => [g.appid, g]));
  const r = cg({ appids: [2, 99, 3], index: 0, interested: 1 }, byId);
  expect(r.game?.appid).toBe(3);
  expect(r.queue).toEqual({ appids: [2, 99, 3], index: 2, interested: 1 });
  const end = cg({ appids: [2, 99], index: 0, interested: 0 }, byId);
  expect(end.game).toBeNull();
  expect(end.queue.index).toBe(2);
  expect(cg({ appids: [1], index: 0, interested: 0 }, byId).game?.appid).toBe(1);
});

test('discover store round-trips, rejects bad shapes and removes the key on null', async () => {
  const store = memoryStore();
  const q = { appids: [1, 2, 3], index: 2, interested: 1 };
  await saveDiscover(store, q);
  expect(await loadDiscover(store)).toEqual(q);
  await saveDiscover(store, null);
  expect(await store.getItem('discover:v1')).toBeNull();
  expect(await loadDiscover(store)).toBeNull();
  const bad = [
    { appids: [1], index: 2, interested: 0 }, { appids: [1], index: -1, interested: 0 },
    { appids: [1], index: 0.5, interested: 0 }, { appids: ['a'], index: 0, interested: 0 },
    { appids: [1], index: 0, interested: -1 }, { appids: [1], index: 0 }, 'x', null,
  ];
  for (const b of bad) expect(await loadDiscover(memoryStore({ 'discover:v1': JSON.stringify(b) }))).toBeNull();
  expect(await loadDiscover(memoryStore({ 'discover:v1': '{nope' }))).toBeNull();
  expect(await loadDiscover(memoryStore({ 'discover:v1': JSON.stringify({ appids: [1], index: 1, interested: 0 }) }))).not.toBeNull();
});

test('a hidden game is excluded from batches and from the discover queue, but search still returns it', () => {
  const games = [free(1, ['A']), free(2, ['A'])];
  const profile = { ...emptyProfile(), hidden: [2] };
  const p = prices({});
  const batch = buildBatch({ ...base, games, prices: p, profile, rng: seeded(3) });
  expect(batch.map((g) => g.appid)).toEqual([1]);
  expect(build(games, profile)).toEqual([1]);
  const found = search('g2', { games, prices: p, platform: 'native', categories: buildCategories(games), label: () => '' });
  expect(found.games.map((g) => g.appid)).toEqual([2]);
});
