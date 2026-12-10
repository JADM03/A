import { ViewTracker } from '../src/feed/viewTracker';

test('dwell excludes paused time and keeps max progress', () => {
  let t = 0; const tr = new ViewTracker(() => t);
  tr.start(7); t = 1000; tr.progress(0.5); tr.pause(); t = 60000; tr.resume(); t = 61500; tr.progress(0.3);
  expect(tr.finish()).toEqual({ appid: 7, stats: { dwellMs: 2500, maxProgress: 0.5, endedCount: 0, errored: false } });
  expect(tr.finish()).toBeNull();
});
test('ended and errored are recorded', () => {
  const tr = new ViewTracker(() => 0); tr.start(1); tr.ended(); tr.ended(); tr.errored();
  expect(tr.finish()?.stats).toMatchObject({ endedCount: 2, errored: true });
});
test('a view started while paused only counts time after resume', () => {
  let t = 0; const tr = new ViewTracker(() => t);
  tr.pause(); tr.start(3); t = 5000; tr.resume(); t = 6000;
  expect(tr.finish()?.stats.dwellMs).toBe(1000);
});
test('start discards the previous view', () => {
  let t = 0; const tr = new ViewTracker(() => t);
  tr.start(1); tr.progress(0.8); t = 3000; tr.start(2); t = 3500;
  expect(tr.finish()).toEqual({ appid: 2, stats: { dwellMs: 500, maxProgress: 0, endedCount: 0, errored: false } });
});
test('currentAppid names the view being measured', () => {
  const tr = new ViewTracker(() => 0);
  expect(tr.currentAppid).toBeNull();
  tr.start(9);
  expect(tr.currentAppid).toBe(9);
  tr.finish();
  expect(tr.currentAppid).toBeNull();
});
