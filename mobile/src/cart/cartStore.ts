import type { KeyValueStore } from '../data/catalogClient';
import type { CartItem, CartState } from './cart';

const CART_KEY = 'cart:v1';

function isPriceAtAdd(x: unknown): boolean {
  if (x === null) return true;
  if (typeof x !== 'object' || x === undefined) return false;
  const p = x as Record<string, unknown>;
  return typeof p.final === 'number' && typeof p.currency === 'string' && typeof p.formatted === 'string';
}

export function isCartItem(x: unknown): x is CartItem {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.appid === 'number' && typeof o.name === 'string' && typeof o.headerImage === 'string' &&
    typeof o.addedAt === 'number' && typeof o.updatedAt === 'number' && typeof o.deleted === 'boolean' &&
    (o.carriedAt === null || typeof o.carriedAt === 'number') &&
    isPriceAtAdd(o.priceAtAdd)
  );
}

function isCartState(x: unknown): x is CartState {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  return Object.values(x).every(isCartItem);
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
