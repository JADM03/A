import { act, renderHook } from '@testing-library/react-native';
import { usePlaybackPaused } from '../src/feed/useAppActive';
import { fakeAppState } from './helpers';

let app: ReturnType<typeof fakeAppState>;
beforeEach(() => { app = fakeAppState(); });
afterEach(() => app.restore());

test('playback pauses when the app leaves the foreground or the screen loses focus', async () => {
  const { result, rerender, unmount } = await renderHook((p: { focused: boolean }) => usePlaybackPaused(p.focused), { initialProps: { focused: true } });
  expect(result.current).toBe(false);
  await act(async () => app.emit('background'));
  expect(result.current).toBe(true);
  await act(async () => app.emit('active'));
  expect(result.current).toBe(false);
  await rerender({ focused: false });
  expect(result.current).toBe(true);
  await unmount();
  expect(app.listenerCount()).toBe(0);
});
