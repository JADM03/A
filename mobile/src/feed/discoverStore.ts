import type { KeyValueStore } from '../data/catalogClient';
import type { DiscoverQueue } from './discover';

const DISCOVER_KEY = 'discover:v1';

function isQueue(x: unknown): x is DiscoverQueue {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    Array.isArray(o.appids) && o.appids.every((n) => typeof n === 'number') &&
    typeof o.index === 'number' && Number.isInteger(o.index) && o.index >= 0 && o.index <= o.appids.length &&
    typeof o.interested === 'number' && o.interested >= 0
  );
}

export async function loadDiscover(store: KeyValueStore): Promise<DiscoverQueue | null> {
  const raw = await store.getItem(DISCOVER_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isQueue(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveDiscover(store: KeyValueStore, q: DiscoverQueue | null): Promise<void> {
  if (q === null) await store.removeItem(DISCOVER_KEY);
  else await store.setItem(DISCOVER_KEY, JSON.stringify(q));
}
