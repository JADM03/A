import { render } from '@testing-library/react-native';
import * as expoVideo from 'expo-video';
import { TrailerPlayer } from '../src/components/TrailerPlayer';
import type { ViewTracker } from '../src/feed/viewTracker';

const { players, resetPlayers } = expoVideo as unknown as typeof import('../__mocks__/expo-video');
const tracker = { currentAppid: 1, progress: jest.fn(), ended: jest.fn() } as unknown as ViewTracker;
const base = { appid: 1, source: 'u', thumbnail: 't', active: true, paused: false, muted: true, tracker, onError: jest.fn() };

beforeEach(() => resetPlayers());

test('TrailerPlayer applies rate to the player and updates it when it changes', async () => {
  const view = await render(<TrailerPlayer {...base} rate={1.5} />);
  expect(players[0].playbackRate).toBe(1.5);
  await view.rerender(<TrailerPlayer {...base} rate={2} />);
  expect(players[0].playbackRate).toBe(2);
});
