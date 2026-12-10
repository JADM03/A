import { defaultRegion } from '../src/data/region';
import { SUPPORTED_REGIONS } from '@shared/regions';

test('uses the device region when supported', () => {
  expect(defaultRegion('ES')).toBe('es');
  expect(defaultRegion('mx')).toBe('mx');
});
test('falls back to us', () => {
  expect(defaultRegion('DE')).toBe('us');
  expect(defaultRegion(null)).toBe('us');
  expect(defaultRegion(undefined)).toBe('us');
});
test('shared regions are reachable through the alias', () => {
  expect(SUPPORTED_REGIONS).toHaveLength(13);
});
