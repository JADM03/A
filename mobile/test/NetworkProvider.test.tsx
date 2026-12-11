import { act, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { isOffline, NetworkProvider, useNetwork, type NetSource } from '../src/net/NetworkProvider';

type State = { isConnected: boolean | null; isInternetReachable: boolean | null };

function fakeSource() {
  let cb: ((s: State) => void) | null = null;
  const source: NetSource & { emit(s: State): void; refresh: jest.Mock } = {
    subscribe: (fn) => { cb = fn; return () => { cb = null; }; },
    refresh: jest.fn(async () => {}),
    emit: (s) => cb?.(s),
  };
  return source;
}
const ON: State = { isConnected: true, isInternetReachable: true };
const OFF: State = { isConnected: false, isInternetReachable: false };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function setup(source: NetSource) {
  const wrapper = ({ children }: { children: ReactNode }) => <NetworkProvider source={source} graceMs={1500}>{children}</NetworkProvider>;
  return renderHook(() => useNetwork(), { wrapper });
}

test('isOffline: false means no network, null counts as online', () => {
  expect(isOffline(OFF)).toBe(true);
  expect(isOffline({ isConnected: false, isInternetReachable: null })).toBe(true);
  expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
  expect(isOffline({ isConnected: null, isInternetReachable: null })).toBe(false);
  expect(isOffline(ON)).toBe(false);
});

test('offline only after 1500 ms without network; back online hides it at once', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  await act(async () => source.emit(ON));
  await act(async () => source.emit(OFF));
  expect(result.current.offline).toBe(false);
  await act(async () => { jest.advanceTimersByTime(1499); });
  expect(result.current.offline).toBe(false);
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(result.current.offline).toBe(true);
  await act(async () => source.emit(ON));
  expect(result.current.offline).toBe(false);
});

test('a first state that is offline shows the overlay at once, with no grace', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  await act(async () => source.emit(OFF));
  expect(result.current.offline).toBe(true);
  await act(async () => source.emit(ON));
  expect(result.current.offline).toBe(false);
  await act(async () => source.emit(OFF));
  expect(result.current.offline).toBe(false);
});

test('a blip shorter than the grace period never shows the overlay', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  await act(async () => source.emit(ON));
  await act(async () => source.emit(OFF));
  await act(async () => { jest.advanceTimersByTime(1000); });
  await act(async () => source.emit(ON));
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(result.current.offline).toBe(false);
});

test('null counts as online', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  await act(async () => source.emit({ isConnected: null, isInternetReachable: null }));
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(result.current.offline).toBe(false);
});

test('retry calls refresh', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  await act(async () => result.current.retry());
  expect(source.refresh).toHaveBeenCalledTimes(1);
});

test('onReconnect fires when the network returns, and stops after unsubscribing', async () => {
  const source = fakeSource();
  const { result } = await setup(source);
  const cb = jest.fn();
  const off = result.current.onReconnect(cb);
  await act(async () => source.emit(ON));
  expect(cb).not.toHaveBeenCalled();
  await act(async () => source.emit(OFF));
  await act(async () => source.emit(ON));
  expect(cb).toHaveBeenCalledTimes(1);
  off();
  await act(async () => source.emit(OFF));
  await act(async () => source.emit(ON));
  expect(cb).toHaveBeenCalledTimes(1);
});

test('outside the provider the network is always online', async () => {
  const { result } = await renderHook(() => useNetwork());
  expect(result.current.offline).toBe(false);
  expect(() => result.current.retry()).not.toThrow();
  expect(typeof result.current.onReconnect(() => {})).toBe('function');
});

test('unsubscribes from the source on unmount', async () => {
  const source = fakeSource();
  const unsubscribe = jest.fn();
  const subscribe = jest.fn(() => unsubscribe);
  const view = await render(<NetworkProvider source={{ subscribe, refresh: source.refresh }}><></></NetworkProvider>);
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(unsubscribe).not.toHaveBeenCalled();
  await view.unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
