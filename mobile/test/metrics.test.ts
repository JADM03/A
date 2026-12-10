import { summarize } from '../src/perf/metrics';

test('summarize', () => expect(summarize([100, 300, 200, 400, 1000])).toEqual({ count: 5, median: 300, p90: 1000 }));
test('summarize uses nearest rank and handles empty input', () => {
  expect(summarize([4, 1, 3, 2])).toEqual({ count: 4, median: 2, p90: 4 });
  expect(summarize([])).toEqual({ count: 0, median: 0, p90: 0 });
});
