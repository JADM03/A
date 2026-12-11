import type { RegionCode } from '@shared/regions';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useNetwork } from '../net/NetworkProvider';
import type { KeyValueStore } from './catalogClient';
import { useCatalogData, type CatalogState } from './useCatalogData';

type CatalogContextValue = CatalogState & { retry(): void };

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogDataProvider({ children, region, deps }: {
  children: ReactNode;
  region: RegionCode;
  deps?: { fetchFn?: typeof fetch; store?: KeyValueStore };
}) {
  const state = useCatalogData(region, deps);
  const { retry, refresh, refreshFailed } = state;
  const data = state.status === 'ready' ? state.data : null;
  const error = state.status === 'error' ? state.error : null;
  // After a failed load, the network coming back retries without the user pressing anything.
  const { onReconnect } = useNetwork();
  const failed = error !== null;
  useEffect(() => (failed ? onReconnect(retry) : undefined), [failed, onReconnect, retry]);
  // A cached catalog whose background refresh failed is refreshed in place when the network returns (no loading state).
  useEffect(() => (refreshFailed ? onReconnect(refresh) : undefined), [refreshFailed, onReconnect, refresh]);
  const value = useMemo<CatalogContextValue>(
    () => (data ? { status: 'ready', data, retry } : error ? { status: 'error', error, retry } : { status: 'loading', retry }),
    [data, error, retry],
  );
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used inside <CatalogDataProvider>');
  return ctx;
}
