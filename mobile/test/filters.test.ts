import { matchesFilter, filterKey, buildChips } from '../src/feed/filters';
import { game, prices } from './helpers';

const p = prices({});

test('matchesFilter by kind', () => {
  const g = game({ appid: 1, genres: ['RPG', 'Indie'], groups: ['new'] });
  expect(matchesFilter(g, { kind: 'genre', genre: 'RPG' }, p)).toBe(true);
  expect(matchesFilter(g, { kind: 'genre', genre: 'Action' }, p)).toBe(false);
  expect(matchesFilter(g, { kind: 'new' }, p)).toBe(true);
  expect(matchesFilter(g, { kind: 'upcoming' }, p)).toBe(false);
  expect(matchesFilter(g, { kind: 'all' }, p)).toBe(true);
});
test('buildChips: fixed chips, then Indie, then top genres by frequency', () => {
  const games = [
    ...Array.from({ length: 5 }, (_, i) => game({ appid: i, genres: ['Action', 'Indie'] })),
    ...Array.from({ length: 3 }, (_, i) => game({ appid: 10 + i, genres: ['RPG', 'Early Access', 'Free To Play'] })),
  ];
  expect(buildChips(games).map(filterKey)).toEqual(['all', 'sale', 'new', 'upcoming', 'genre:Indie', 'genre:Action', 'genre:RPG']);
});
