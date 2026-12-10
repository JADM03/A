import { FEED_CONFIG, type FeedConfig } from './config';
import type { SignalKind } from './profile';

export interface ViewStats {
  dwellMs: number;
  maxProgress: number;
  endedCount: number;
  errored: boolean;
}

export function signalsForView(v: ViewStats, cfg: FeedConfig = FEED_CONFIG): SignalKind[] {
  if (v.errored) return [];
  if (v.dwellMs < cfg.skipMs && v.endedCount === 0) return ['skip'];
  if (v.maxProgress >= cfg.completeRatio || v.endedCount >= 1) {
    return v.endedCount >= 2 ? ['complete', 'replay'] : ['complete'];
  }
  if (v.dwellMs >= cfg.interestMs || v.maxProgress >= cfg.interestRatio) return ['interest'];
  return [];
}
