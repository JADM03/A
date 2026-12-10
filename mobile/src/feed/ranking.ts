import type { CatalogGame, RegionPrices } from '@shared/catalog';
import { FEED_CONFIG, type FeedConfig } from './config';
import { isEligible, isOnSale, type Platform } from './eligibility';
import { matchesFilter, type FeedFilter } from './filters';
import { scoreGame, type Profile } from './profile';

export interface BatchInput {
  games: CatalogGame[]; prices: RegionPrices; profile: Profile; filter: FeedFilter; platform: Platform;
  shown: number[];          // appids already shown this session, in order
  rng: () => number;        // Math.random in production; seeded in tests
  cfg?: FeedConfig;
}

/** Fresh candidates first; older layers only top the pool up to n, oldest first. */
function layeredPool(candidates: CatalogGame[], seen: number[], shown: number[], n: number): CatalogGame[] {
  const byId = new Map(candidates.map((g) => [g.appid, g]));
  const shownSet = new Set(shown);
  const seenSet = new Set(seen);
  const fresh = candidates.filter((g) => !shownSet.has(g.appid) && !seenSet.has(g.appid));
  if (fresh.length >= n) return fresh;
  const pick = (ids: number[]) => ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const seenLayer = pick(seen.filter((id) => !shownSet.has(id)));
  const shownLayer = pick([...new Set(shown)]);
  return [...fresh, ...seenLayer, ...shownLayer].slice(0, n);
}

/** Splits `total` by `shares` with the largest remainder method. */
function allocate(total: number, shares: number[]): number[] {
  const exact = shares.map((s) => total * s);
  const counts = exact.map(Math.floor);
  let left = total - counts.reduce((a, b) => a + b, 0);
  const order = exact.map((_, i) => i).sort((a, b) => (exact[b] - counts[b]) - (exact[a] - counts[a]));
  for (const i of order) {
    if (left <= 0) break;
    counts[i] += 1;
    left -= 1;
  }
  return counts;
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Places `specials` evenly spread among `main`. */
function interleave<T>(main: T[], specials: T[]): T[] {
  if (main.length === 0) return specials;
  const total = main.length + specials.length;
  const slots = new Set(specials.map((_, i) => Math.floor(((i + 1) * total) / (specials.length + 1))));
  const out: T[] = [];
  let m = 0;
  let s = 0;
  for (let pos = 0; pos < total; pos++) out.push(slots.has(pos) ? specials[s++] : main[m++]);
  return out;
}

export function buildBatch(input: BatchInput): CatalogGame[] {
  const { games, prices, profile, filter, platform, shown, rng } = input;
  const cfg = input.cfg ?? FEED_CONFIG;
  const n = cfg.batchSize;

  const candidates = games.filter((g) => isEligible(g, prices, platform) && matchesFilter(g, filter, prices));
  const pool = layeredPool(candidates, profile.seen, shown, n);
  if (pool.length === 0) return [];

  const unreviewedSlots = Math.round(n * cfg.unreviewedShare);
  const exploreSlots = Math.round(n * cfg.exploreShare) - unreviewedSlots;
  const mainSlots = n - unreviewedSlots - exploreSlots;

  const taken = new Set<number>();
  const take = (from: CatalogGame[], count: number): CatalogGame[] => {
    const picked = shuffle(from.filter((g) => !taken.has(g.appid)), rng).slice(0, Math.max(0, count));
    picked.forEach((g) => taken.add(g.appid));
    return picked;
  };

  const ok = pool.filter((g) => g.quality === 'ok');
  const unreviewed = pool.filter((g) => g.quality === 'new-unreviewed');
  let main: CatalogGame[];
  let explore: CatalogGame[] = [];

  if (profile.signalCount < cfg.coldStartSignals) {
    const [nNew, nSale, nUpcoming] = allocate(mainSlots + exploreSlots, [cfg.mix.new, cfg.mix.sale, cfg.mix.upcoming]);
    main = [
      ...take(ok.filter((g) => g.groups.includes('new')), nNew),
      ...take(ok.filter((g) => isOnSale(g, prices)), nSale),
      ...take(ok.filter((g) => g.comingSoon), nUpcoming),
    ];
    main.push(...take(ok, mainSlots + exploreSlots - main.length));
  } else {
    const scored = shuffle(ok, rng).map((g) => ({ g, score: scoreGame(profile, g) }));
    const top = [...scored].sort((a, b) => b.score - a.score).slice(0, cfg.exploitTopK).map((x) => x.g);
    main = take(top, mainSlots);
    main.push(...take(ok, mainSlots - main.length));
    const cold = scored.filter((x) => x.score <= 0).map((x) => x.g);
    explore = take(cold.filter((g) => g.groups.includes('new')), exploreSlots);
    explore.push(...take(cold, exploreSlots - explore.length));
    explore.push(...take(ok, exploreSlots - explore.length));
  }

  const unreviewedPicks = take(unreviewed, unreviewedSlots);
  unreviewedPicks.push(...take(ok, unreviewedSlots - unreviewedPicks.length));
  const special = [...explore, ...unreviewedPicks];

  // Whatever is still short (small pools) is topped up with any ok game left, then unreviewed.
  const target = Math.min(n, pool.length);
  main.push(...take(ok, target - main.length - special.length));
  main.push(...take(unreviewed, target - main.length - special.length));

  const batch = interleave(shuffle(main, rng), shuffle(special, rng));
  const last = shown[shown.length - 1];
  if (batch.length > 1 && batch[0].appid === last) [batch[0], batch[1]] = [batch[1], batch[0]];
  return batch;
}
