import type { CatalogGame } from '@shared/catalog';
import { useCallback, useRef, useState } from 'react';
import type { CatalogData } from '../data/catalogClient';
import type { Platform } from './eligibility';
import { filterKey, type FeedFilter } from './filters';
import type { Profile } from './profile';
import { FEED_CONFIG } from './config';
import { buildDiscoverBatch } from './discover';
import { buildBatch } from './ranking';

export type FeedSource = 'feed' | 'discover';
interface FeedArgs {
  data: CatalogData; profile: Profile; filter: FeedFilter; platform: Platform; rng?: () => number; source?: FeedSource;
  /** False while the stored profile is still loading (default true). */
  loaded?: boolean;
  /** Asked when the profile finishes loading: true while the user has not moved from the first game. */
  isPristine?: () => boolean;
}
interface FeedState { key: string; data: CatalogData; items: CatalogGame[]; loaded: boolean }

function batch(a: FeedArgs, shown: number[]): CatalogGame[] {
  if (a.source === 'discover') {
    return buildDiscoverBatch({
      games: a.data.catalog.games, prices: a.data.prices, profile: a.profile,
      platform: a.platform, shown, rng: a.rng ?? Math.random, size: FEED_CONFIG.batchSize,
    });
  }
  return buildBatch({
    games: a.data.catalog.games, prices: a.data.prices, profile: a.profile,
    filter: a.filter, platform: a.platform, shown, rng: a.rng ?? Math.random,
  });
}

/**
 * Session feed: one ranked batch up front and another on every `loadMore` (which returns whether it
 * added any). `source: 'discover'` ranks the games the profile likes least instead. Items already in the
 * list never change; profile updates only shape later batches. A filter/platform change, or new
 * data arriving while the feed is still empty, rebuilds the list from scratch; so does the stored profile
 * finishing its load, as long as the user is still on the first game.
 */
export function useFeed(args: FeedArgs): { items: CatalogGame[]; loadMore(): boolean } {
  const argsRef = useRef(args);
  argsRef.current = args;
  const key = `${args.platform}|${filterKey(args.filter)}`;

  const shownRef = useRef<number[]>([]);
  const [state, setState] = useState<FeedState>(() => {
    const items = batch(args, []);
    shownRef.current = items.map((g) => g.appid);
    return { key, data: args.data, items, loaded: args.loaded ?? true };
  });

  let current = state;
  const loaded = args.loaded ?? true;
  const profileArrived = loaded && !state.loaded;
  if (state.key !== key || (state.data !== args.data && state.items.length === 0) || (profileArrived && (args.isPristine?.() ?? true))) {
    // Derived-state reset during render: React re-renders immediately with the new list.
    const items = batch(args, []);
    shownRef.current = items.map((g) => g.appid);
    current = { key, data: args.data, items, loaded };
    setState(current);
  } else if (profileArrived) {
    current = { ...state, loaded };
    setState(current);
  }

  const loadMore = useCallback(() => {
    const next = batch(argsRef.current, shownRef.current);
    if (next.length === 0) return false;
    shownRef.current = [...shownRef.current, ...next.map((g) => g.appid)];
    setState((s) => ({ ...s, items: [...s.items, ...next] }));
    return true;
  }, []);

  return { items: current.items, loadMore };
}
