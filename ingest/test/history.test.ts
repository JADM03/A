import { describe, it, expect } from 'vitest';
import type { PriceEntry } from '../../shared/catalog.js';
import { mergeHistory, type PriceHistory } from '../src/history.js';

const T = '2026-12-02T10:00:00.000Z';
const T_PREV = '2026-11-01T10:00:00.000Z';

const p = (final: number): PriceEntry => ({
  initial: 1999,
  final,
  discountPercent: 50,
  formatted: `${final / 100}€`,
});

describe('mergeHistory', () => {
  it('crea entrada nueva', () => {
    expect(mergeHistory({}, { '10': p(999) }, T)['10']).toEqual({
      lastFinal: 999,
      lowestFinal: 999,
      lowestAt: T,
      updatedAt: T,
    });
  });

  it('actualiza el mínimo si baja', () => {
    const prev: PriceHistory = {
      '10': { lastFinal: 999, lowestFinal: 999, lowestAt: T_PREV, updatedAt: T_PREV },
    };
    expect(mergeHistory(prev, { '10': p(499) }, T)['10']).toEqual({
      lastFinal: 499,
      lowestFinal: 499,
      lowestAt: T,
      updatedAt: T,
    });
  });

  it('mantiene el mínimo si sube', () => {
    const prev: PriceHistory = {
      '10': { lastFinal: 499, lowestFinal: 499, lowestAt: T_PREV, updatedAt: T_PREV },
    };
    expect(mergeHistory(prev, { '10': p(999) }, T)['10']).toEqual({
      lastFinal: 999,
      lowestFinal: 499,
      lowestAt: T_PREV,
      updatedAt: T,
    });
  });

  it('conserva appids ausentes en esta ejecución', () => {
    const prev: PriceHistory = {
      '20': { lastFinal: 300, lowestFinal: 300, lowestAt: T_PREV, updatedAt: T_PREV },
    };
    const next = mergeHistory(prev, { '10': p(999) }, T);
    expect(next['20']).toEqual(prev['20']);
    expect(next['10']).toBeDefined();
  });

  it('no muta el historial previo', () => {
    const prev: PriceHistory = {
      '10': { lastFinal: 999, lowestFinal: 999, lowestAt: T_PREV, updatedAt: T_PREV },
    };
    const snapshot = structuredClone(prev);
    mergeHistory(prev, { '10': p(499) }, T);
    expect(prev).toEqual(snapshot);
  });
});
