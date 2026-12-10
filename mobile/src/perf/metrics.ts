const REPORT_EVERY = 20;
const firstFrameSamples: number[] = [];

function nearestRank(sorted: number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

export function summarize(samples: number[]): { count: number; median: number; p90: number } {
  if (samples.length === 0) return { count: 0, median: 0, p90: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  return { count: sorted.length, median: nearestRank(sorted, 0.5), p90: nearestRank(sorted, 0.9) };
}

/** Time from a trailer becoming active to its first rendered frame (0 when it was already preloaded). */
export function recordFirstFrame(appid: number, ms: number): void {
  firstFrameSamples.push(ms);
  if (__DEV__ && firstFrameSamples.length % REPORT_EVERY === 0) {
    const { count, median, p90 } = summarize(firstFrameSamples);
    console.log(`[perf] first frame: n=${count} median=${median}ms p90=${p90}ms (last appid ${appid})`);
  }
}
