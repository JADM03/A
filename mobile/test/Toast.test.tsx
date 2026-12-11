import { act, fireEvent, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ToastProvider, useToast, useToastOffset } from '../src/components/Toast';
import { NetworkProvider } from '../src/net/NetworkProvider';
import { renderWithSettings as render } from './helpers';

function Trigger({ onAction }: { onAction?: () => void }) {
  const toast = useToast();
  return (
    <>
      <Pressable onPress={() => toast.show('first')}><Text>one</Text></Pressable>
      <Pressable onPress={() => toast.show('second', onAction ? { label: 'Act', onPress: onAction } : undefined)}><Text>two</Text></Pressable>
    </>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

test('a new toast replaces the current one; it hides after 4000 ms', async () => {
  await render(<ToastProvider><Trigger /></ToastProvider>);
  await fireEvent.press(screen.getByText('one'));
  expect(screen.getByText('first')).toBeTruthy();
  await wait(3000);
  await fireEvent.press(screen.getByText('two'));
  expect(screen.queryByText('first')).toBeNull();
  expect(screen.getByText('second')).toBeTruthy();
  // The replaced toast's timer does not cut the new one short.
  await wait(3999);
  expect(screen.getByText('second')).toBeTruthy();
  await wait(1);
  expect(screen.queryByText('second')).toBeNull();
});

test('the action runs and dismisses the toast', async () => {
  const onAction = jest.fn();
  await render(<ToastProvider><Trigger onAction={onAction} /></ToastProvider>);
  await fireEvent.press(screen.getByText('two'));
  await fireEvent.press(screen.getByText('Act'));
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('second')).toBeNull();
});

function Raised({ px, on }: { px: number; on: boolean }) {
  useToastOffset(on ? px : 0);
  return null;
}

test('a focused screen can raise the toast above its controls, and it drops back afterwards', async () => {
  const bottom = () => StyleSheet.flatten(screen.getByTestId('toast-wrap').props.style).bottom;
  const tree = (on: boolean) => <ToastProvider><Raised px={200} on={on} /><Trigger /></ToastProvider>;
  await render(tree(true));
  await fireEvent.press(screen.getByText('one'));
  expect(bottom()).toBe(200 + 16);
  await screen.rerender(tree(false));
  expect(bottom()).toBe(16);
});

test('no toast is shown above the offline screen', async () => {
  let cb: ((s: { isConnected: boolean; isInternetReachable: boolean }) => void) | null = null;
  const source = { subscribe: (fn: typeof cb) => { cb = fn; return () => {}; }, refresh: async () => {} };
  await render(<NetworkProvider source={source as never}><ToastProvider><Trigger /></ToastProvider></NetworkProvider>);
  await fireEvent.press(screen.getByText('one'));
  expect(screen.getByText('first')).toBeTruthy();
  await act(async () => { cb?.({ isConnected: false, isInternetReachable: false }); });
  expect(screen.queryByText('first')).toBeNull();
});
