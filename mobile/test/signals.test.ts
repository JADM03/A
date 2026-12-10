import { signalsForView, type ViewStats } from '../src/feed/signals';

const v = (o: Partial<ViewStats>): ViewStats => ({ dwellMs: 5000, maxProgress: 0.3, endedCount: 0, errored: false, ...o });
test('quick swipe is a skip', () => expect(signalsForView(v({ dwellMs: 1500 }))).toEqual(['skip']));
test('watched to 90% is complete', () => expect(signalsForView(v({ maxProgress: 0.92 }))).toEqual(['complete']));
test('looped twice is complete + one replay', () => expect(signalsForView(v({ endedCount: 3, maxProgress: 1 }))).toEqual(['complete', 'replay']));
test('middle ground gives nothing', () => expect(signalsForView(v({}))).toEqual([]));
test('a failed trailer never counts', () => expect(signalsForView(v({ dwellMs: 500, errored: true }))).toEqual([]));
