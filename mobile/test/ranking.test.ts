import { isEligible, isOnSale } from '../src/feed/eligibility';
import { emptyProfile } from '../src/feed/profile';
import { buildBatch } from '../src/feed/ranking';
import { base, catalog, coldCatalog, prices } from './fixtures';

test('cold start: 40/40/20 mix plus 2 unreviewed', () => {
  const b = buildBatch({ ...base, profile: emptyProfile(), games: coldCatalog });
  expect(b).toHaveLength(20);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
  const ok = b.filter(g => g.quality === 'ok');
  expect(ok.filter(g => g.groups.includes('new'))).toHaveLength(7);
  expect(ok.filter(g => isOnSale(g, prices))).toHaveLength(7);
  expect(ok.filter(g => g.comingSoon)).toHaveLength(4);
});
test('warm: exploits liked genre, keeps exploration and unreviewed quota', () => {
  const profile = { ...emptyProfile(), weights: { RPG: 5 }, signalCount: 20 };
  const b = buildBatch({ ...base, profile });
  expect(b.filter(g => g.genres.includes('RPG'))).toHaveLength(16);
  expect(b.filter(g => g.quality === 'ok' && !g.genres.includes('RPG'))).toHaveLength(2);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
});
test('genre filter keeps only that genre', () => {
  const b = buildBatch({ ...base, filter: { kind: 'genre', genre: 'RPG' } });
  expect(b.length).toBeGreaterThan(0);
  expect(b.every(g => g.genres.includes('RPG'))).toBe(true);
});
test('no duplicates, nothing ineligible, nothing already shown while fresh remain', () => {
  const shown = catalog.slice(0, 40).map(g => g.appid);
  const b = buildBatch({ ...base, shown });
  expect(new Set(b.map(g => g.appid)).size).toBe(b.length);
  expect(b.some(g => shown.includes(g.appid))).toBe(false);
  expect(b.every(g => isEligible(g, prices, 'native'))).toBe(true);
});
test('everything seen: recycles instead of ending', () => {
  const few = catalog.slice(0, 5);
  const profile = { ...emptyProfile(), seen: few.map(g => g.appid) };
  expect(buildBatch({ ...base, games: few, profile, shown: few.map(g => g.appid) })).toHaveLength(5);
});
test('filter with no matches returns an empty batch', () => {
  expect(buildBatch({ ...base, filter: { kind: 'genre', genre: 'Racing' } })).toEqual([]);
});
