import type { KeyValueStore } from '../data/catalogClient';
import type { CartState } from './cart';

const CART_KEY = 'cart:v1';

function isItem(x: unknown): boolean {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.appid === 'number' && typeof o.name === 'string' && typeof o.headerImage === 'string' &&
    typeof o.addedAt === 'number' && typeof o.updatedAt === 'number' && typeof o.deleted === 'boolean' &&
    (o.carriedAt === null || typeof o.carriedAt === 'number') &&
    (o.priceAtAdd === null || (typeof o.priceAtAdd === 'object' && o.priceAtAdd !== undefined))
  );
}

function isCartState(x: unknown): x is CartState {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  return Object.values(x).every(isItem);
}

export async function loadCart(store: KeyValueStore): Promise<CartState> {
  const raw = await store.getItem(CART_KEY);
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isCartState(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveCart(store: KeyValueStore, s: CartState): Promise<void> {
  await store.setItem(CART_KEY, JSON.stringify(s));
}
