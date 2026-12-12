import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as expoVideo from 'expo-video';
import { TrailerPlayer, type TrailerPlayerHandle } from '../src/components/TrailerPlayer';
import type { ViewTracker } from '../src/feed/viewTracker';

const { players, resetPlayers, videoViews } = expoVideo as unknown as typeof import('../__mocks__/expo-video');
const tracker = { currentAppid: 1, progress: jest.fn(), ended: jest.fn() } as unknown as ViewTracker;
const base = { appid: 1, source: 'u', thumbnail: 't', active: true, paused: false, muted: true, tracker, onError: jest.fn() };

beforeEach(() => resetPlayers());

test('TrailerPlayer applies rate to the player and updates it when it changes', async () => {
  const view = await render(<TrailerPlayer {...base} rate={1.5} />);
  expect(players[0].playbackRate).toBe(1.5);
  await view.rerender(<TrailerPlayer {...base} rate={2} />);
  expect(players[0].playbackRate).toBe(2);
});

test('leaving full screen keeps the trailer at the same second and keeps a user pause', async () => {
  // The user paused at second 12; native full screen exit resets the player and may restart it.
  await render(<TrailerPlayer {...base} rate={1} paused />);
  const [player] = players;
  player.currentTime = 12;
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenEnter');
  player.currentTime = 0;
  player.playing = true;
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenExit');
  expect(player.currentTime).toBe(12);
  expect(player.playing).toBe(false);
});

test('leaving full screen resumes a trailer that was playing', async () => {
  await render(<TrailerPlayer {...base} rate={1} />);
  const [player] = players;
  player.currentTime = 7;
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenEnter');
  player.currentTime = 0;
  player.playing = false;
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenExit');
  expect(player.currentTime).toBe(7);
  expect(player.playing).toBe(true);
});

test('progress is reported while active, seek moves the player and reports it, and the view can enter full screen', async () => {
  const onProgress = jest.fn();
  const ref = createRef<TrailerPlayerHandle>();
  const view = await render(<TrailerPlayer {...base} rate={1} ref={ref} onProgress={onProgress} />);
  const [player] = players;
  player.duration = 40;
  await act(async () => player.emit('timeUpdate', { currentTime: 10 }));
  expect(onProgress).toHaveBeenLastCalledWith(10, 40);
  await act(async () => ref.current!.seek(25));
  expect(player.currentTime).toBe(25);
  expect(onProgress).toHaveBeenLastCalledWith(25, 40);
  await act(async () => { void ref.current!.enterFullscreen(); });
  expect(videoViews[0].enterFullscreen).toHaveBeenCalled();
  onProgress.mockClear();
  await view.rerender(<TrailerPlayer {...base} rate={1} ref={ref} active={false} onProgress={onProgress} />);
  await act(async () => player.emit('timeUpdate', { currentTime: 30 }));
  expect(onProgress).not.toHaveBeenCalled();
});

test('leaving full screen after real progress does not rewind the trailer', async () => {
  await render(<TrailerPlayer {...base} rate={1} />);
  const [player] = players;
  player.currentTime = 12;
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenEnter');
  player.currentTime = 40; // watched or scrubbed while JS events were not delivered
  await fireEvent(screen.getByTestId('video-view'), 'fullscreenExit');
  expect(player.currentTime).toBe(40);
});
