import type { CatalogGame } from '@shared/catalog';
import { buildDiscoverBatch } from '../src/feed/discover';
import { buildCategories } from '../src/feed/filters';
import { emptyProfile, type Profile } from '../src/feed/profile';
import { buildBatch } from '../src/feed/ranking';
import { search } from '../src/feed/search';
import { base, seeded } from './fixtures';
import { game, prices } from './helpers';

const free = (appid: number, genres: string[] = [], extra: Partial<CatalogGame> = {}) =>
  game({ appid, name: `G${appid}`, isFree: true, genres, ...extra });
const profileWith = (weights: Record<string, number>, extra: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), weights, ...extra });

test('a hidden game is excluded from batches and discover batches, but search still returns it', () => {
  const games = [free(1, ['A']), free(2, ['A'])];
  const profile = { ...emptyProfile(), hidden: [2] };
  const p = prices({});
  const batch = buildBatch({ ...base, games, prices: p, profile, rng: seeded(3) });
  expect(batch.map((g) => g.appid)).toEqual([1]);
  expect(buildDiscoverBatch({ games, prices: p, platform: 'native', profile, shown: [], rng: seeded(1), size: 10 }).map((g) => g.appid)).toEqual([1]);
  const found = search('g2', { games, prices: p, platform: 'native', categories: buildCategories(games), label: () => '' });
  expect(found.games.map((g) => g.appid)).toEqual([2]);
});

describe('buildDiscoverBatch', () => {
  const batch = (games: CatalogGame[], profile: Profile, extra: { shown?: number[]; rng?: () => number; size?: number } = {}) =>
    buildDiscoverBatch({
      games, prices: prices({}), platform: 'native', profile,
      shown: extra.shown ?? [], rng: extra.rng ?? seeded(1), size: extra.size ?? 10,
    }).map((g) => g.appid);

  test('only eligible, not hidden games with a score of 0 or less', () => {
    const games = [free(1, ['B']), free(2, ['B']), free(3, ['A']), game({ appid: 4, genres: ['B'] }), free(5, ['B'])];
    const out = batch(games, profileWith({ A: 4, B: -1 }, { hidden: [2] }));
    expect([...out].sort()).toEqual([1, 5]);
  });

  test('unexplored genres (score 0) come before disliked ones, the most rejected last', () => {
    const games = [free(1, ['Z']), free(2, ['Y']), free(3, ['X'])];
    expect(batch(games, profileWith({ Z: -5, Y: 0, X: -1 }))).toEqual([2, 3, 1]);
  });

  test('unseen games come before seen ones', () => {
    const games = [free(1, ['Z']), free(2, ['Y']), free(3, ['X'])];
    expect(batch(games, profileWith({ Z: 0, Y: -3, X: -1 }, { seen: [1, 2] }))).toEqual([3, 1, 2]);
  });

  test('games already shown are not repeated, and the batch is empty when none are left', () => {
    const games = [free(1), free(2), free(3)];
    expect([...batch(games, emptyProfile(), { shown: [2] })].sort()).toEqual([1, 3]);
    expect(batch(games, emptyProfile(), { shown: [1, 2, 3] })).toEqual([]);
  });

  test('ties are shuffled with rng', () => {
    const games = Array.from({ length: 8 }, (_, i) => free(i + 1, ['T']));
    const profile = profileWith({ T: 0 });
    const a = batch(games, profile, { rng: seeded(1) });
    const b = batch(games, profile, { rng: seeded(2) });
    expect([...a].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a).not.toEqual(b);
    expect(batch(games, profile, { rng: seeded(1) })).toEqual(a);
  });

  test('size caps the batch', () => {
    const games = Array.from({ length: 8 }, (_, i) => free(i + 1));
    expect(batch(games, emptyProfile(), { size: 3 })).toHaveLength(3);
  });
});
