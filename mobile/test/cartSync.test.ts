import { cartFromDocs } from '../src/cart/cartRemote';
import { syncCart } from '../src/cart/cartSync';
import { fakeCartRemote, item } from './helpers';

afterEach(() => jest.useRealTimers());

test('syncCart pulls, merges and pushes only what changed', async () => {
  const remote = fakeCartRemote({ u1: { '3': item(3, { updatedAt: 7 }) } });
  const merged = await syncCart('u1', { '1': item(1, { updatedAt: 10 }) }, { remote });
  expect(Object.keys(merged).sort()).toEqual(['1', '3']);
  expect(remote.pushed).toEqual([[1]]);
});

test('syncCart does not push when nothing changed locally', async () => {
  const remote = fakeCartRemote({ u1: { '3': item(3, { updatedAt: 7 }) } });
  await syncCart('u1', {}, { remote });
  expect(remote.pushed).toEqual([]);
});

test('syncCart times out when the network hangs', async () => {
  jest.useFakeTimers();
  const p = syncCart('u1', {}, { remote: fakeCartRemote({}, { hang: true }), timeoutMs: 15000 });
  jest.advanceTimersByTime(15000);
  await expect(p).rejects.toThrow();
});

test('syncCart fails when the remote fails and clears its timer', async () => {
  jest.useFakeTimers();
  await expect(syncCart('u1', {}, { remote: fakeCartRemote({}, { fail: true }) })).rejects.toThrow();
  expect(jest.getTimerCount()).toBe(0);
});

test('syncCart stops before pushing when the session is no longer current', async () => {
  const remote = fakeCartRemote();
  await expect(syncCart('u1', { '1': item(1, { updatedAt: 1 }) }, { remote, isCurrent: () => false })).rejects.toThrow();
  expect(remote.pushed).toEqual([]);
});

test('cartFromDocs keeps valid documents and drops invalid ones', () => {
  const good = item(4, { updatedAt: 3, priceAtAdd: { final: 999, currency: 'EUR', formatted: '9,99€' } });
  const cart = cartFromDocs([
    { id: '4', data: good },
    { id: '5', data: item(6) },                                         // appid does not match the id
    { id: '7', data: { ...item(7), priceAtAdd: {} } },                  // malformed price
    { id: '8', data: { ...item(8), updatedAt: 'x' } },
    { id: '9', data: null },
  ]);
  expect(cart).toEqual({ '4': good });
});
