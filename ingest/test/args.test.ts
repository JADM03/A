import { describe, it, expect } from 'vitest';
import { parseArgs } from '../src/args.js';

describe('parseArgs', () => {
  it('acepta --data y --limit válidos', () => {
    expect(parseArgs(['--data', 'd', '--limit', '5'])).toEqual({ data: 'd', limit: 5 });
  });
  it('acepta solo --data', () => {
    expect(parseArgs(['--data', 'd'])).toEqual({ data: 'd', limit: undefined });
  });
  it('rechaza si falta --data', () => {
    expect(parseArgs([])).toBeNull();
    expect(parseArgs(['--limit', '5'])).toBeNull();
  });
  it('rechaza --data sin valor (toma otra opción)', () => {
    expect(parseArgs(['--data', '--limit', '5'])).toBeNull();
    expect(parseArgs(['--data'])).toBeNull();
  });
  it('rechaza opciones desconocidas', () => {
    expect(parseArgs(['--data', 'd', '--foo'])).toBeNull();
    expect(parseArgs(['--data', 'd', 'x'])).toBeNull();
  });
  it('rechaza --limit 0', () => {
    expect(parseArgs(['--data', 'd', '--limit', '0'])).toBeNull();
  });
});
