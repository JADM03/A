import { createTapDetector } from '../src/feed/tap';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('single tap fires after the delay', () => {
  const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); jest.advanceTimersByTime(249); expect(onSingle).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1); expect(onSingle).toHaveBeenCalledTimes(1); expect(onDouble).not.toHaveBeenCalled();
});
test('double tap fires once and suppresses the single', () => {
  const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); jest.advanceTimersByTime(100); d.tap(); jest.advanceTimersByTime(500);
  expect(onDouble).toHaveBeenCalledTimes(1); expect(onSingle).not.toHaveBeenCalled();
});
test('a third tap starts a new gesture', () => {
  const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); d.tap(); d.tap(); jest.advanceTimersByTime(250);
  expect(onDouble).toHaveBeenCalledTimes(1); expect(onSingle).toHaveBeenCalledTimes(1);
});
test('cancel drops a pending tap', () => {
  const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); d.cancel(); jest.advanceTimersByTime(500);
  expect(onSingle).not.toHaveBeenCalled(); expect(onDouble).not.toHaveBeenCalled();
});
test('a custom delay is respected', () => {
  const onSingle = jest.fn();
  const d = createTapDetector({ onSingle, onDouble: jest.fn(), delayMs: 100 });
  d.tap(); jest.advanceTimersByTime(100);
  expect(onSingle).toHaveBeenCalledTimes(1);
});
