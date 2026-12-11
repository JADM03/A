import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { OfflineOverlay } from '../src/components/OfflineOverlay';
import { useAppActive } from '../src/feed/useAppActive';
import { NetworkProvider, type NetSource } from '../src/net/NetworkProvider';
import { SettingsProvider } from '../src/settings/SettingsProvider';
import { enSettings, memoryStore } from './helpers';

type State = { isConnected: boolean | null; isInternetReachable: boolean | null };
const ON: State = { isConnected: true, isInternetReachable: true };
const OFF: State = { isConnected: false, isInternetReachable: false };

function fakeSource() {
  let cb: ((s: State) => void) | null = null;
  const source: NetSource & { emit(s: State): void; refresh: jest.Mock } = {
    subscribe: (fn) => { cb = fn; return () => { cb = null; }; },
    refresh: jest.fn(async () => {}),
    emit: (s) => cb?.(s),
  };
  return source;
}

function Counter() {
  const [n, setN] = useState(0);
  return <Pressable onPress={() => setN((v) => v + 1)}><Text>{`count ${n}`}</Text></Pressable>;
}

function app(source: NetSource) {
  return (
    <SettingsProvider initial={enSettings} store={memoryStore()}>
      <NetworkProvider source={source} graceMs={1500}>
        <View style={{ flex: 1 }}>
          <Counter />
          <OfflineOverlay />
        </View>
      </NetworkProvider>
    </SettingsProvider>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the overlay covers any screen without unmounting it', async () => {
  const source = fakeSource();
  await render(app(source));
  await act(async () => { fireEvent.press(await screen.findByText('count 0')); });
  expect(screen.queryByText('No connection')).toBeNull();
  await act(async () => source.emit(ON));
  await act(async () => source.emit(OFF));
  await act(async () => { jest.advanceTimersByTime(1500); });
  expect(screen.getByText('No connection')).toBeTruthy();
  expect(screen.getByText('Check your connection. We will retry as soon as it is back.')).toBeTruthy();
  expect(screen.getByText('count 1', { includeHiddenElements: true })).toBeTruthy();
  await act(async () => source.emit(ON));
  expect(screen.queryByText('No connection')).toBeNull();
  expect(screen.getByText('count 1', { includeHiddenElements: true })).toBeTruthy();
});

test('the retry button asks the source to refresh', async () => {
  const source = fakeSource();
  await render(app(source));
  await act(async () => source.emit(OFF));
  await act(async () => { jest.advanceTimersByTime(1500); });
  await act(async () => { fireEvent.press(screen.getByText('Retry')); });
  expect(source.refresh).toHaveBeenCalledTimes(1);
});

test('playback is paused while the overlay is shown', async () => {
  const source = fakeSource();
  const { result } = await renderHook(() => useAppActive(), {
    wrapper: ({ children }) => <NetworkProvider source={source} graceMs={1500}>{children}</NetworkProvider>,
  });
  expect(result.current).toBe(true);
  await act(async () => source.emit(ON));
  await act(async () => source.emit(OFF));
  expect(result.current).toBe(true);
  await act(async () => { jest.advanceTimersByTime(1500); });
  expect(result.current).toBe(false);
  await act(async () => source.emit(ON));
  expect(result.current).toBe(true);
});
