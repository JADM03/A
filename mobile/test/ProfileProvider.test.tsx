import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ProfileProvider, useProfile } from '../src/feed/ProfileProvider';
import { applySignal, emptyProfile } from '../src/feed/profile';
import { memoryStore } from './helpers';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('loads the stored profile, keeps signals recorded before it loaded and saves with a 1 s debounce', async () => {
  const stored = applySignal(emptyProfile(), 'complete', ['RPG']);
  const store = memoryStore({ 'profile:v1': JSON.stringify(stored) });
  const setItem = jest.spyOn(store, 'setItem');
  const wrapper = ({ children }: { children: ReactNode }) => <ProfileProvider store={store}>{children}</ProfileProvider>;
  const { result } = await renderHook(() => useProfile(), { wrapper });

  await act(async () => { result.current.record('skip', ['Action']); });
  await act(async () => { await Promise.resolve(); });
  expect(result.current.profile.weights).toEqual({ RPG: 1, Action: -0.5 });

  await act(async () => { result.current.markSeen(42); });
  await act(async () => { jest.advanceTimersByTime(900); });
  expect(setItem).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(200); });
  expect(setItem).toHaveBeenCalledTimes(1);
  expect(JSON.parse(setItem.mock.calls[0][1])).toMatchObject({ weights: { RPG: 1, Action: -0.5 }, signalCount: 2, seen: [42] });
});
