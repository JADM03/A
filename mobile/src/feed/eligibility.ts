import type { CatalogGame, RegionPrices, Trailer } from '@shared/catalog';

export type Platform = 'native' | 'web';

export function pickSource(trailer: Trailer, platform: Platform): string | null {
  if (platform === 'native') return trailer.hls ?? trailer.mp4 ?? null;
  return trailer.mp4 ?? null;
}

export function isEligible(game: CatalogGame, prices: RegionPrices, platform: Platform): boolean {
  const available = game.isFree || game.comingSoon || prices.prices[String(game.appid)] !== undefined;
  return available && pickSource(game.trailer, platform) !== null;
}

export function isOnSale(game: CatalogGame, prices: RegionPrices): boolean {
  const entry = prices.prices[String(game.appid)];
  return entry !== undefined && entry.discountPercent > 0;
}
