import { fireEvent, render, screen } from '@testing-library/react-native';
import { formatTime, Timeline } from '../src/components/Timeline';

const touch = (x: number) => ({ nativeEvent: { locationX: x } });

async function renderBar(props: { current?: number; duration: number }, handlers = { onSeek: jest.fn(), onScrubbingChange: jest.fn() }) {
  await render(<Timeline current={props.current ?? 0} duration={props.duration} {...handlers} />);
  const bar = screen.getByTestId('timeline');
  await fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 28 } } });
  return { bar, ...handlers };
}

test('formatTime gives m:ss', () => {
  expect(formatTime(42)).toBe('0:42');
  expect(formatTime(90)).toBe('1:30');
  expect(formatTime(0)).toBe('0:00');
  expect(formatTime(605.9)).toBe('10:05');
  expect(formatTime(-3)).toBe('0:00');
});

test('dragging the timeline seeks to that point on release and reports scrubbing', async () => {
  const { bar, onSeek, onScrubbingChange } = await renderBar({ current: 10, duration: 60 });
  await fireEvent(bar, 'responderGrant', touch(50));
  expect(onScrubbingChange).toHaveBeenLastCalledWith(true);
  await fireEvent(bar, 'responderMove', touch(100));
  expect(onSeek).not.toHaveBeenCalled();
  // While dragging the label follows the finger: half of 60 s.
  expect(screen.getByText('0:30 / 1:00')).toBeTruthy();
  await fireEvent(bar, 'responderRelease', touch(100));
  expect(onSeek).toHaveBeenCalledTimes(1);
  expect(onSeek).toHaveBeenCalledWith(30);
  expect(onScrubbingChange).toHaveBeenLastCalledWith(false);
  expect(screen.queryByText('0:30 / 1:00')).toBeNull();
});

test('dragging past the ends clamps to the video', async () => {
  const { bar, onSeek } = await renderBar({ duration: 60 });
  await fireEvent(bar, 'responderGrant', touch(-20));
  await fireEvent(bar, 'responderMove', touch(500));
  await fireEvent(bar, 'responderRelease', touch(500));
  expect(onSeek).toHaveBeenCalledWith(60);
});

test('a drag that is taken over does not seek', async () => {
  const { bar, onSeek, onScrubbingChange } = await renderBar({ duration: 60 });
  await fireEvent(bar, 'responderGrant', touch(50));
  await fireEvent(bar, 'responderTerminate', touch(50));
  expect(onSeek).not.toHaveBeenCalled();
  expect(onScrubbingChange).toHaveBeenLastCalledWith(false);
});

test('the timeline does nothing when the duration is unknown', async () => {
  const { bar, onSeek, onScrubbingChange } = await renderBar({ current: 0, duration: 0 });
  await fireEvent(bar, 'responderGrant', touch(50));
  await fireEvent(bar, 'responderMove', touch(100));
  await fireEvent(bar, 'responderRelease', touch(100));
  expect(onSeek).not.toHaveBeenCalled();
  expect(onScrubbingChange).not.toHaveBeenCalled();
  expect(screen.getByTestId('timeline-fill').props.style).toEqual(expect.objectContaining({ width: '0%' }));
});

test('unmounting mid-drag releases the scrub lock', async () => {
  const { bar, onSeek, onScrubbingChange } = await renderBar({ duration: 60 });
  await fireEvent(bar, 'responderGrant', touch(50));
  expect(onScrubbingChange).toHaveBeenLastCalledWith(true);
  await screen.unmount();
  expect(onScrubbingChange).toHaveBeenLastCalledWith(false);
  expect(onSeek).not.toHaveBeenCalled();
});

test('unmounting when not scrubbing sends nothing', async () => {
  const { onScrubbingChange } = await renderBar({ duration: 60 });
  await screen.unmount();
  expect(onScrubbingChange).not.toHaveBeenCalled();
});
