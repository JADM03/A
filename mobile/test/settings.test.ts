import { SUPPORTED_REGIONS } from '@shared/regions';
import { defaultSettings, loadSettings, REGION_INFO, saveSettings } from '../src/settings/settings';
import { memoryStore } from './helpers';

test('defaultSettings uses detection', () => {
  expect(defaultSettings({ timeZone: 'Europe/Madrid', regionCode: 'US', languageCode: 'en' }))
    .toEqual({ version: 1, region: 'es', language: 'en', regionChosen: false });
});

test('loadSettings: invalid region or language falls back', async () => {
  const fb = defaultSettings({});
  expect(await loadSettings(memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'zz', language: 'en', regionChosen: true }) }), fb)).toEqual(fb);
  expect(await loadSettings(memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'us', language: 'fr', regionChosen: true }) }), fb)).toEqual(fb);
  expect(await loadSettings(memoryStore({ 'settings:v1': 'not json' }), fb)).toEqual(fb);
  expect(await loadSettings(memoryStore(), fb)).toEqual(fb);
});

test('a detected (not chosen) region follows the device on next start', async () => {
  const store = memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'us', language: 'en', regionChosen: false }) });
  expect((await loadSettings(store, defaultSettings({ timeZone: 'Europe/Madrid' }))).region).toBe('es');
});

test('a chosen region wins over detection and survives a save/load round trip', async () => {
  const store = memoryStore();
  await saveSettings(store, { version: 1, region: 'mx', language: 'es', regionChosen: true });
  expect(await loadSettings(store, defaultSettings({ timeZone: 'Europe/Madrid' })))
    .toEqual({ version: 1, region: 'mx', language: 'es', regionChosen: true });
});

test('every supported region has a name in both languages and a currency', () => {
  for (const r of SUPPORTED_REGIONS) {
    expect(REGION_INFO[r].name.en).not.toBe('');
    expect(REGION_INFO[r].name.es).not.toBe('');
    expect(REGION_INFO[r].currency).toMatch(/^[A-Z]{3}$/);
  }
});
