import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RegionCode } from '@shared/regions';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchFresh, loadCached, type CatalogData, type KeyValueStore } from './catalogClient';

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; data: CatalogData }
  | { status: 'error'; error: Error };

const LOADING: CatalogState = { status: 'loading' };

export function useCatalogData(
  region: RegionCode,
  deps: { fetchFn?: typeof fetch; store?: KeyValueStore } = {},
): CatalogState & { retry(): void } {
  const depsRef = useRef(deps);
  depsRef.current = deps;
  // The state is tagged with the region it was loaded for, so a region change
  // reads as `loading` immediately instead of showing the previous region's data.
  const [tagged, setTagged] = useState<{ region: RegionCode; state: CatalogState }>({ region, state: LOADING });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const fetchFn = depsRef.current.fetchFn ?? fetch;
    const store = depsRef.current.store ?? AsyncStorage;
    let cancelled = false;
    let hasData = false;
    const set = (state: CatalogState) => { if (!cancelled) setTagged({ region, state }); };
    set(LOADING);
    (async () => {
      try {
        const cached = await loadCached(store, region);
        if (cached) { hasData = true; set({ status: 'ready', data: cached }); }
      } catch { /* cache unreadable: fall through to network */ }
      try {
        set({ status: 'ready', data: await fetchFresh(fetchFn, store, region) });
      } catch (e) {
        if (!hasData) set({ status: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      }
    })();
    return () => { cancelled = true; };
  }, [region, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const state = tagged.region === region ? tagged.state : LOADING;
  return { ...state, retry };
}
