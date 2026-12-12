import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { PlaybackProvider, usePlayback } from '../src/feed/PlaybackProvider';

let api: ReturnType<typeof usePlayback>;
function Probe() {
  api = usePlayback();
  return <Text testID="speed">{String(api.speed)}</Text>;
}

test('speed starts at 1 and setSpeed changes it', async () => {
  await render(<PlaybackProvider><Probe /></PlaybackProvider>);
  expect(screen.getByTestId('speed').props.children).toBe('1');
  await act(async () => api.setSpeed(1.5));
  expect(screen.getByTestId('speed').props.children).toBe('1.5');
});

test('outside the provider speed is 1', async () => {
  await render(<Probe />);
  expect(screen.getByTestId('speed').props.children).toBe('1');
  expect(() => api.setSpeed(2)).not.toThrow();
  expect(api.speed).toBe(1);
});
