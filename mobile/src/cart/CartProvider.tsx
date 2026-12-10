import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CatalogGame, PriceEntry } from '@shared/catalog';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { KeyValueStore } from '../data/catalogClient';
import { useProfile } from '../feed/ProfileProvider';
import { cartCount, cartReducer, visibleItems, type CartAction, type CartItem, type CartState } from './cart';
import { loadCart, saveCart } from './cartStore';

const SAVE_DEBOUNCE_MS = 500;

interface CartContextValue {
  items: CartItem[];
  count: number;
  has(appid: number): boolean;
  add(game: CatalogGame, price: PriceEntry | undefined, currency: string): void;
  remove(appid: number): void;
  toggle(game: CatalogGame, price: PriceEntry | undefined, currency: string): void;
  markCarried(appid: number): void;
  state: CartState;
  replace(state: CartState): void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children, store, now = Date.now }: { children: ReactNode; store?: KeyValueStore; now?: () => number }) {
  const { record } = useProfile();
  const storeRef = useRef<KeyValueStore>(store ?? AsyncStorage);
  const [state, setState] = useState<CartState>({});
  // Actions made before the stored cart has loaded are replayed on top of it.
  const pending = useRef<CartAction[] | null>([]);
  // Synchronous mirror of the state, so an add can tell whether it is effective.
  const stateRef = useRef<CartState>(state);

  useEffect(() => {
    let cancelled = false;
    loadCart(storeRef.current)
      .catch((): CartState => ({}))
      .then((loaded) => {
        if (cancelled) return;
        const actions = pending.current ?? [];
        pending.current = null;
        const next = actions.reduce(cartReducer, loaded);
        stateRef.current = next;
        setState(next);
      });
    return () => { cancelled = true; };
  }, []);

  const dispatch = useCallback((a: CartAction) => {
    pending.current?.push(a);
    const next = cartReducer(stateRef.current, a);
    stateRef.current = next;
    setState(next);
  }, []);

  // Debounced save; skipped until the stored cart is loaded so it is never overwritten by an empty one.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    saveCart(storeRef.current, stateRef.current).catch(() => {});
  }, []);
  useEffect(() => {
    if (pending.current !== null) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [state, flush]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') flush(); });
    return () => { sub.remove(); flush(); };
  }, [flush]);

  const add = useCallback((game: CatalogGame, price: PriceEntry | undefined, currency: string) => {
    const before = stateRef.current[String(game.appid)];
    if (before && !before.deleted) return;
    dispatch({ type: 'add', game, price, currency, now: now() });
    record('cart', game.genres);
  }, [dispatch, now, record]);
  const remove = useCallback((appid: number) => dispatch({ type: 'remove', appid, now: now() }), [dispatch, now]);
  const toggle = useCallback((game: CatalogGame, price: PriceEntry | undefined, currency: string) => {
    const cur = stateRef.current[String(game.appid)];
    if (cur && !cur.deleted) remove(game.appid);
    else add(game, price, currency);
  }, [add, remove]);
  const markCarried = useCallback((appid: number) => dispatch({ type: 'markCarried', appid, now: now() }), [dispatch, now]);
  const replace = useCallback((s: CartState) => dispatch({ type: 'replace', state: s }), [dispatch]);

  const value = useMemo<CartContextValue>(() => ({
    items: visibleItems(state),
    count: cartCount(state),
    has: (appid) => { const i = state[String(appid)]; return !!i && !i.deleted; },
    add, remove, toggle, markCarried, state, replace,
  }), [state, add, remove, toggle, markCarried, replace]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
