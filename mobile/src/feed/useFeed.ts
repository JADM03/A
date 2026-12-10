import type { CatalogGame } from '@shared/catalog';
import { useCallback, useRef, useState } from 'react';
import type { CatalogData } from '../data/catalogClient';
import type { Platform } from './eligibility';
import { filterKey, type FeedFilter } from './filters';
import type { Profile } from './profile';
import { buildBatch } from './ranking';

interface FeedArgs { data: CatalogData; profile: Profile; filter: FeedFilter; platform: Platform; rng?: () => number }
interface FeedState { key: string; data: CatalogData; items: CatalogGame[] }

function batch(a: FeedArgs, shown: number[]): CatalogGame[] {
  return buildBatch({
    games: a.data.catalog.games, prices: a.data.prices, profile: a.profile,
    filter: a.filter, platform: a.platform, shown, rng: a.rng ?? Math.random,
  });
}

/**
 * Session feed: one ranked batch up front and another on every `loadMore`. Items already in the
 * list never change; profile updates only shape later batches. A filter/platform change, or new
 * data arriving while the feed is still empty, rebuilds the list from scratch.
 */
export function useFeed(args: FeedArgs): { items: CatalogGame[]; loadMore(): void } {
  const argsRef = useRef(args);
  argsRef.current = args;
  const key = `${args.platform}|${filterKey(args.filter)}`;

  const shownRef = useRef<number[]>([]);
  const [state, setState] = useState<FeedState>(() => {
    const items = batch(args, []);
    shownRef.current = items.map((g) => g.appid);
    return { key, data: args.data, items };
  });

  let current = state;
  if (state.key !== key || (state.data !== args.data && state.items.length === 0)) {
    // Derived-state reset during render: React re-renders immediately with the new list.
    const items = batch(args, []);
    shownRef.current = items.map((g) => g.appid);
    current = { key, data: args.data, items };
    setState(current);
  }

  const loadMore = useCallback(() => {
    const next = batch(argsRef.current, shownRef.current);
    if (next.length === 0) return;
    shownRef.current = [...shownRef.current, ...next.map((g) => g.appid)];
    setState((s) => ({ ...s, items: [...s.items, ...next] }));
  }, []);

  return { items: current.items, loadMore };
}
