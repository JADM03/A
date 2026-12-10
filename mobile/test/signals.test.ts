import { signalsForView, type ViewStats } from '../src/feed/signals';

const v = (o: Partial<ViewStats>): ViewStats => ({ dwellMs: 5000, maxProgress: 0.3, endedCount: 0, errored: false, ...o });
test('quick swipe is a skip', () => expect(signalsForView(v({ dwellMs: 1500 }))).toEqual(['skip']));
test('watched to 90% is complete', () => expect(signalsForView(v({ maxProgress: 0.92 }))).toEqual(['complete']));
test('looped twice is complete + one replay', () => expect(signalsForView(v({ endedCount: 3, maxProgress: 1 }))).toEqual(['complete', 'replay']));
test('middle ground gives nothing', () => expect(signalsForView(v({}))).toEqual([]));
test('a failed trailer never counts', () => expect(signalsForView(v({ dwellMs: 500, errored: true }))).toEqual([]));
test('8 s of a trailer is interest', () => expect(signalsForView(v({ dwellMs: 9000, maxProgress: 0.2 }))).toEqual(['interest']));
test('half of a trailer is interest', () => expect(signalsForView(v({ dwellMs: 3000, maxProgress: 0.55 }))).toEqual(['interest']));
test('short of both thresholds is nothing', () => expect(signalsForView(v({ dwellMs: 3000, maxProgress: 0.3 }))).toEqual([]));
test('a complete view is not also interest', () => expect(signalsForView(v({ dwellMs: 30000, maxProgress: 0.92 }))).toEqual(['complete']));
