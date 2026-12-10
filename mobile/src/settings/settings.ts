import { SUPPORTED_REGIONS, type RegionCode } from '@shared/regions';
import type { KeyValueStore } from '../data/catalogClient';
import { detectRegion } from '../data/region';
import { detectLanguage, type Language } from '../i18n/strings';

export interface Settings {
  version: 1;
  region: RegionCode;
  language: Language;
  /** True once the user picked the region by hand; until then it follows the device on every start. */
  regionChosen: boolean;
}

const KEY = 'settings:v1';

export const REGION_INFO: Record<RegionCode, { name: { en: string; es: string }; currency: string }> = {
  us: { name: { en: 'United States', es: 'Estados Unidos' }, currency: 'USD' },
  gb: { name: { en: 'United Kingdom', es: 'Reino Unido' }, currency: 'GBP' },
  es: { name: { en: 'Spain', es: 'España' }, currency: 'EUR' },
  mx: { name: { en: 'Mexico', es: 'México' }, currency: 'MXN' },
  br: { name: { en: 'Brazil', es: 'Brasil' }, currency: 'BRL' },
  ar: { name: { en: 'Argentina', es: 'Argentina' }, currency: 'USD' },
  cl: { name: { en: 'Chile', es: 'Chile' }, currency: 'CLP' },
  co: { name: { en: 'Colombia', es: 'Colombia' }, currency: 'COP' },
  pe: { name: { en: 'Peru', es: 'Perú' }, currency: 'PEN' },
  ca: { name: { en: 'Canada', es: 'Canadá' }, currency: 'CAD' },
  au: { name: { en: 'Australia', es: 'Australia' }, currency: 'AUD' },
  jp: { name: { en: 'Japan', es: 'Japón' }, currency: 'JPY' },
  pl: { name: { en: 'Poland', es: 'Polonia' }, currency: 'PLN' },
};

export function defaultSettings(env: { timeZone?: string | null; regionCode?: string | null; languageCode?: string | null }): Settings {
  return {
    version: 1,
    region: detectRegion({ timeZone: env.timeZone, regionCode: env.regionCode }),
    language: detectLanguage(env.languageCode),
    regionChosen: false,
  };
}

export async function loadSettings(store: KeyValueStore, fallback: Settings): Promise<Settings> {
  try {
    const raw = await store.getItem(KEY);
    if (raw === null) return fallback;
    const s = JSON.parse(raw) as Partial<Settings> | null;
    if (
      !s || s.version !== 1 ||
      !(SUPPORTED_REGIONS as readonly unknown[]).includes(s.region) ||
      (s.language !== 'en' && s.language !== 'es') ||
      typeof s.regionChosen !== 'boolean'
    ) return fallback;
    return { version: 1, region: s.regionChosen ? s.region! : fallback.region, language: s.language, regionChosen: s.regionChosen };
  } catch {
    return fallback;
  }
}

export async function saveSettings(store: KeyValueStore, s: Settings): Promise<void> {
  await store.setItem(KEY, JSON.stringify(s));
}
