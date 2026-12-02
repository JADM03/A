import { describe, it, expect } from 'vitest';
import type { HttpClient } from '../src/http.js';
import { fetchRegionPrices, fetchSaleEndDates, pricesUrl } from '../src/steam/prices.js';

function fakeHttp(respond: (url: string) => unknown) {
  const urls: string[] = [];
  const http: HttpClient = {
    async getJson<T>(url: string): Promise<T> {
      urls.push(url);
      return respond(url) as T;
    },
    async getText(): Promise<string> {
      throw new Error('not used');
    },
  };
  return { http, urls };
}

const price = (initial: number, final: number, pct: number, formatted: string) => ({
  success: true,
  data: {
    price_overview: {
      currency: 'EUR',
      initial,
      final,
      discount_percent: pct,
      final_formatted: formatted,
    },
  },
});

describe('prices', () => {
  it('pricesUrl construye la URL con ids, cc y filtro', () => {
    expect(pricesUrl([1, 2], 'es')).toBe(
      'https://store.steampowered.com/api/appdetails?appids=1,2&cc=es&filters=price_overview',
    );
  });

  it('agrupa en lotes de batch', async () => {
    const { http, urls } = fakeHttp(() => ({}));
    const ids = Array.from({ length: 120 }, (_, i) => i + 1);
    await fetchRegionPrices(http, ids, 'es', 50);
    expect(urls).toHaveLength(3);
  });

  it('mapea price_overview y la moneda', async () => {
    const { http } = fakeHttp(() => ({ '10': price(1999, 999, 50, '9,99€') }));
    const r = await fetchRegionPrices(http, [10], 'es', 50);
    expect(r.currency).toBe('EUR');
    expect(r.prices['10']).toEqual({ initial: 1999, final: 999, discountPercent: 50, formatted: '9,99€' });
  });

  it('omite gratis (data: []) y no disponibles (success:false)', async () => {
    const { http } = fakeHttp(() => ({
      '10': price(1999, 999, 50, '9,99€'),
      '20': { success: true, data: [] },
      '30': { success: false },
    }));
    const r = await fetchRegionPrices(http, [10, 20, 30], 'es', 50);
    expect(r.prices['20']).toBeUndefined();
    expect(r.prices['30']).toBeUndefined();
    expect(r.prices['10']).toBeDefined();
  });

  it('currency es null si ningún juego tiene precio', async () => {
    const { http } = fakeHttp(() => ({ '20': { success: true, data: [] } }));
    const r = await fetchRegionPrices(http, [20], 'es', 50);
    expect(r).toEqual({ currency: null, prices: {} });
  });

  it('fetchSaleEndDates convierte discount_expiration a ISO', async () => {
    const { http, urls } = fakeHttp(() => ({
      specials: { items: [{ id: 10, discount_expiration: 1796490000 }, { id: 11 }] },
    }));
    const ends = await fetchSaleEndDates(http, 'es');
    expect(ends['10']).toBe('2026-12-05T17:00:00.000Z');
    expect(ends['11']).toBeUndefined();
    expect(urls[0]).toBe('https://store.steampowered.com/api/featuredcategories?cc=es&l=english');
  });

  it('fetchSaleEndDates ignora discount_expiration no positivo', async () => {
    const { http } = fakeHttp(() => ({
      specials: { items: [{ id: 10, discount_expiration: 0 }, { id: 11, discount_expiration: -5 }] },
    }));
    expect(await fetchSaleEndDates(http, 'es')).toEqual({});
  });

  it('fetchSaleEndDates tolera ausencia de specials o items', async () => {
    expect(await fetchSaleEndDates(fakeHttp(() => ({})).http, 'es')).toEqual({});
    expect(await fetchSaleEndDates(fakeHttp(() => ({ specials: {} })).http, 'es')).toEqual({});
  });
});
