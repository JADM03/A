export type GameGroup = 'new' | 'sale' | 'upcoming';
export type Quality = 'ok' | 'new-unreviewed';
export interface Trailer { hls?: string; mp4?: string; thumbnail: string }
export interface CatalogGame {
  appid: number; name: string; headerImage: string;
  genres: string[]; categories: string[];
  releaseDate: string | null;   // ISO yyyy-mm-dd o null
  releaseDateRaw: string; comingSoon: boolean;
  reviewCount: number; isFree: boolean;
  groups: GameGroup[]; quality: Quality; trailer: Trailer;
}
export interface Catalog { version: 1; generatedAt: string; games: CatalogGame[] }
export interface PriceEntry { initial: number; final: number; discountPercent: number; formatted: string; saleEndsAt?: string }
export interface RegionPrices { version: 1; region: string; currency: string; generatedAt: string; prices: Record<string, PriceEntry> }
