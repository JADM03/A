import { defaultRegion, detectRegion, regionFromTimeZone } from '../src/data/region';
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

describe('time zone first', () => {
  test('a phone in Madrid with an English (US) locale is in Spain', () => {
    expect(detectRegion({ timeZone: 'Europe/Madrid', regionCode: 'US' })).toBe('es');
  });
  test('the Canary Islands and Ceuta are Spain', () => {
    expect(regionFromTimeZone('Atlantic/Canary')).toBe('es');
    expect(regionFromTimeZone('Africa/Ceuta')).toBe('es');
  });
  test('Buenos Aires in both spellings is Argentina', () => {
    expect(regionFromTimeZone('America/Argentina/Buenos_Aires')).toBe('ar');
    expect(regionFromTimeZone('America/Buenos_Aires')).toBe('ar');
    expect(regionFromTimeZone('America/Argentina/Cordoba')).toBe('ar');
  });
  test('one zone per remaining region', () => {
    expect(regionFromTimeZone('Europe/London')).toBe('gb');
    expect(regionFromTimeZone('Europe/Warsaw')).toBe('pl');
    expect(regionFromTimeZone('Asia/Tokyo')).toBe('jp');
    expect(regionFromTimeZone('Australia/Sydney')).toBe('au');
    expect(regionFromTimeZone('America/Santiago')).toBe('cl');
    expect(regionFromTimeZone('America/Bogota')).toBe('co');
    expect(regionFromTimeZone('America/Lima')).toBe('pe');
    expect(regionFromTimeZone('America/Mexico_City')).toBe('mx');
    expect(regionFromTimeZone('America/Sao_Paulo')).toBe('br');
    expect(regionFromTimeZone('America/Toronto')).toBe('ca');
    expect(regionFromTimeZone('America/New_York')).toBe('us');
    expect(regionFromTimeZone('America/Indiana/Indianapolis')).toBe('us');
    expect(regionFromTimeZone('Pacific/Honolulu')).toBe('us');
  });
  test('an unknown time zone falls back to the locale region', () => {
    expect(regionFromTimeZone('Europe/Berlin')).toBeNull();
    expect(detectRegion({ timeZone: 'Europe/Berlin', regionCode: 'MX' })).toBe('mx');
  });
  test('no time zone and no region code is us', () => {
    expect(detectRegion({ timeZone: null, regionCode: null })).toBe('us');
    expect(detectRegion({ timeZone: undefined, regionCode: undefined })).toBe('us');
  });
});

test('less common zones of the supported regions', () => {
  expect(regionFromTimeZone('America/Punta_Arenas')).toBe('cl');
  expect(regionFromTimeZone('America/Ciudad_Juarez')).toBe('mx');
  expect(regionFromTimeZone('America/Eirunepe')).toBe('br');
  for (const tz of [
    'America/Resolute', 'America/Rankin_Inlet', 'America/Cambridge_Bay', 'America/Inuvik', 'America/Dawson',
    'America/Dawson_Creek', 'America/Fort_Nelson', 'America/Swift_Current', 'America/Atikokan',
    'America/Blanc-Sablon', 'America/Creston', 'America/Montreal', 'America/Thunder_Bay',
  ]) expect([tz, regionFromTimeZone(tz)]).toEqual([tz, 'ca']);
  for (const tz of ['America/Cordoba', 'America/Mendoza', 'America/Catamarca', 'America/Jujuy', 'America/Rosario']) {
    expect([tz, regionFromTimeZone(tz)]).toEqual([tz, 'ar']);
  }
  expect(regionFromTimeZone('America/Louisville')).toBe('us');
  expect(regionFromTimeZone('America/Fort_Wayne')).toBe('us');
  expect(regionFromTimeZone('US/Eastern')).toBe('us');
  expect(regionFromTimeZone('US/Pacific')).toBe('us');
});
