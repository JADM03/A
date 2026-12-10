import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RegionCode } from '@shared/regions';
import { useCallback, useEffect, useState } from 'react';
import { fetchFresh, loadCached, type CatalogData, type KeyValueStore } from './catalogClient';

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; data: CatalogData }
  | { status: 'error'; error: Error };

export function useCatalogData(
  region: RegionCode,
  deps: { fetchFn?: typeof fetch; store?: KeyValueStore } = {},
): CatalogState & { retry(): void } {
  const fetchFn = deps.fetchFn ?? fetch;
  const store = deps.store ?? AsyncStorage;
  const [state, setState] = useState<CatalogState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let hasData = false;
    (async () => {
      try {
        const cached = await loadCached(store, region);
        if (cancelled) return;
        if (cached) { hasData = true; setState({ status: 'ready', data: cached }); }
      } catch { /* cache unreadable: fall through to network */ }
      try {
        const fresh = await fetchFresh(fetchFn, store, region);
        if (!cancelled) setState({ status: 'ready', data: fresh });
      } catch (e) {
        if (!cancelled && !hasData) setState({ status: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      }
    })();
    return () => { cancelled = true; };
    // fetchFn/store identity may change every render in callers; reload only on region/retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
