import type { RegionCode } from '@shared/regions';
import { getCalendars, getLocales } from 'expo-localization';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { KeyValueStore } from './catalogClient';
import { detectRegion } from './region';
import { useCatalogData, type CatalogState } from './useCatalogData';

type CatalogContextValue = CatalogState & { retry(): void };

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogDataProvider({ children, region, deps }: {
  children: ReactNode;
  region?: RegionCode;
  deps?: { fetchFn?: typeof fetch; store?: KeyValueStore };
}) {
  const [deviceRegion] = useState(() =>
    detectRegion({ timeZone: getCalendars()[0]?.timeZone, regionCode: getLocales()[0]?.regionCode }),
  );
  const state = useCatalogData(region ?? deviceRegion, deps);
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
