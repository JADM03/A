import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { CartProvider, useCart } from '../src/cart/CartProvider';
import type { KeyValueStore } from '../src/data/catalogClient';
import { ProfileProvider, useProfile } from '../src/feed/ProfileProvider';
import { fakeAppState, game, item, memoryStore } from './helpers';

let app: ReturnType<typeof fakeAppState>;
beforeEach(() => { jest.useFakeTimers(); app = fakeAppState(); });
afterEach(() => { app.restore(); jest.useRealTimers(); });

const wrapperFor = (store: KeyValueStore, profileStore: KeyValueStore = memoryStore()) =>
  ({ children }: { children: ReactNode }) => (
    <ProfileProvider store={profileStore}><CartProvider store={store} now={() => 7}>{children}</CartProvider></ProfileProvider>
  );
const both = () => ({ cart: useCart(), profile: useProfile() });

test('persists and restores; add records the cart signal once', async () => {
  const store = memoryStore();
  const first = await renderHook(both, { wrapper: wrapperFor(store) });
  const g = game({ appid: 5, genres: ['RPG'] });
  await act(async () => { first.result.current.cart.add(g, undefined, 'EUR'); });
  await act(async () => { first.result.current.cart.add(g, undefined, 'EUR'); });
  expect(first.result.current.profile.profile.weights).toEqual({ RPG: 3 });
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(JSON.parse((await store.getItem('cart:v1')) as string)['5']).toMatchObject({ appid: 5, deleted: false });
  await first.unmount();

  const second = await renderHook(both, { wrapper: wrapperFor(store) });
  await act(async () => { await Promise.resolve(); });
  expect(second.result.current.cart.count).toBe(1);
  expect(second.result.current.cart.has(5)).toBe(true);
});

test('toggle removes then re-adds; removing does not record a signal', async () => {
  const { result } = await renderHook(both, { wrapper: wrapperFor(memoryStore()) });
  const g = game({ appid: 5, genres: ['RPG'] });
  await act(async () => { result.current.cart.toggle(g, undefined, 'EUR'); });
  await act(async () => { result.current.cart.toggle(g, undefined, 'EUR'); });
  expect(result.current.cart.has(5)).toBe(false);
  expect(result.current.profile.profile.weights).toEqual({ RPG: 3 });
  await act(async () => { result.current.cart.toggle(g, undefined, 'EUR'); });
  expect(result.current.cart.has(5)).toBe(true);
  expect(result.current.profile.profile.weights).toEqual({ RPG: 6 });
});

test('actions before load apply on top of stored cart; no save before load; flush on background', async () => {
  let resolveLoad: (v: string | null) => void = () => {};
  const setItem = jest.fn(async () => {});
  const store: KeyValueStore = {
    getItem: () => new Promise<string | null>((r) => { resolveLoad = r; }),
    setItem, removeItem: async () => {},
  };
  const { result } = await renderHook(both, { wrapper: wrapperFor(store) });
  await act(async () => { result.current.cart.add(game({ appid: 2 }), undefined, 'EUR'); });
  await act(async () => { jest.advanceTimersByTime(5000); });
  await act(async () => app.emit('background'));
  expect(setItem).not.toHaveBeenCalled();

  await act(async () => { resolveLoad(JSON.stringify({ 1: item(1, { addedAt: 1 }) })); });
  expect(result.current.cart.items.map((i) => i.appid).sort()).toEqual([1, 2]);
  await act(async () => { result.current.cart.markCarried(1); });
  await act(async () => app.emit('background'));
  expect(setItem).toHaveBeenCalledTimes(1);
  expect(JSON.parse((setItem.mock.calls[0] as unknown as [string, string])[1])['1'].carriedAt).toBe(7);
});
