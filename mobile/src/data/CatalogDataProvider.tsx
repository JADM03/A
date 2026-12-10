import type { RegionCode } from '@shared/regions';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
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
  const { retry } = state;
  const data = state.status === 'ready' ? state.data : null;
  const error = state.status === 'error' ? state.error : null;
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
