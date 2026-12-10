import { SUPPORTED_REGIONS, type RegionCode } from '@shared/regions';

export function defaultRegion(regionCode: string | null | undefined): RegionCode {
  const cc = regionCode?.toLowerCase();
  return SUPPORTED_REGIONS.find((r) => r === cc) ?? 'us';
}

const ZONES: Record<RegionCode, readonly string[]> = {
  es: ['Europe/Madrid', 'Atlantic/Canary', 'Africa/Ceuta'],
  gb: ['Europe/London'],
  pl: ['Europe/Warsaw'],
  jp: ['Asia/Tokyo'],
  au: [],
  ar: ['America/Buenos_Aires'],
  cl: ['America/Santiago', 'Pacific/Easter'],
  co: ['America/Bogota'],
  pe: ['America/Lima'],
  mx: [
    'America/Mexico_City', 'America/Cancun', 'America/Monterrey', 'America/Merida', 'America/Chihuahua',
    'America/Hermosillo', 'America/Mazatlan', 'America/Tijuana', 'America/Matamoros', 'America/Ojinaga',
    'America/Bahia_Banderas',
  ],
  br: [
    'America/Sao_Paulo', 'America/Manaus', 'America/Fortaleza', 'America/Recife', 'America/Belem', 'America/Bahia',
    'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Rio_Branco',
    'America/Maceio', 'America/Araguaina', 'America/Santarem', 'America/Noronha',
  ],
  ca: [
    'America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Halifax',
    'America/St_Johns', 'America/Regina', 'America/Moncton', 'America/Whitehorse', 'America/Yellowknife',
    'America/Iqaluit', 'America/Glace_Bay', 'America/Goose_Bay',
  ],
  us: [
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix',
    'America/Anchorage', 'Pacific/Honolulu', 'America/Detroit', 'America/Boise', 'America/Juneau', 'America/Adak',
    'America/Sitka', 'America/Nome', 'America/Yakutat', 'America/Metlakatla', 'America/Menominee',
  ],
};

/** Zone prefixes that belong to a single region (e.g. every `Australia/...` zone). */
const PREFIXES: [string, RegionCode][] = [
  ['Australia/', 'au'],
  ['America/Argentina/', 'ar'],
  ['America/Indiana/', 'us'],
  ['America/Kentucky/', 'us'],
  ['America/North_Dakota/', 'us'],
];

const BY_ZONE = new Map<string, RegionCode>(
  (Object.entries(ZONES) as [RegionCode, readonly string[]][]).flatMap(([region, zones]) => zones.map((z) => [z, region] as const)),
);

/** Supported region for an IANA time zone, or null when the zone is not in one of them. */
export function regionFromTimeZone(timeZone: string | null | undefined): RegionCode | null {
  if (!timeZone) return null;
  return BY_ZONE.get(timeZone) ?? PREFIXES.find(([prefix]) => timeZone.startsWith(prefix))?.[1] ?? null;
}

/**
 * The time zone says where the phone is even when its language is set to another country's
 * (English (US) on a phone in Spain), so it wins over the locale region.
 */
export function detectRegion({ timeZone, regionCode }: {
  timeZone: string | null | undefined;
  regionCode: string | null | undefined;
}): RegionCode {
  return regionFromTimeZone(timeZone) ?? defaultRegion(regionCode);
}
