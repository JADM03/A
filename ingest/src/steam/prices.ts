import type { PriceEntry } from '../../../shared/catalog.js';
import type { HttpClient } from '../http.js';
import { CONFIG } from '../config.js';

interface PriceOverview {
  currency: string;
  initial: number;
  final: number;
  discount_percent: number;
  final_formatted: string;
}

interface PriceEntryResponse {
  success: boolean;
  data?: { price_overview?: PriceOverview } | unknown[];
}

interface FeaturedResponse {
  specials?: { items?: { id: number; discount_expiration?: number }[] };
}

export function pricesUrl(appids: number[], cc: string): string {
  return `https://store.steampowered.com/api/appdetails?appids=${appids.join(',')}&cc=${cc}&filters=price_overview`;
}

export async function fetchRegionPrices(
  http: HttpClient,
  appids: number[],
  cc: string,
  batch: number,
): Promise<{ currency: string | null; prices: Record<string, PriceEntry> }> {
  let currency: string | null = null;
  const prices: Record<string, PriceEntry> = {};
  for (let i = 0; i < appids.length; i += batch) {
    const chunk = appids.slice(i, i + batch);
    const res = await http.getJson<Record<string, PriceEntryResponse | undefined>>(
      pricesUrl(chunk, cc),
    );
    for (const id of chunk) {
      const entry = res[String(id)];
      if (!entry || !entry.success || !entry.data || Array.isArray(entry.data)) continue;
      const po = entry.data.price_overview;
      if (!po) continue;
      if (currency === null) currency = po.currency;
      prices[String(id)] = {
        initial: po.initial,
        final: po.final,
        discountPercent: po.discount_percent,
        formatted: po.final_formatted,
      };
    }
  }
  return { currency, prices };
}

export async function fetchSaleEndDates(
  http: HttpClient,
  cc: string,
): Promise<Record<string, string>> {
  const res = await http.getJson<FeaturedResponse>(
    `https://store.steampowered.com/api/featuredcategories?cc=${cc}&l=${CONFIG.lang}`,
  );
  const ends: Record<string, string> = {};
  for (const item of res.specials?.items ?? []) {
    if (typeof item.discount_expiration !== 'number' || !(item.discount_expiration > 0)) continue;
    ends[String(item.id)] = new Date(item.discount_expiration * 1000).toISOString();
  }
  return ends;
}
