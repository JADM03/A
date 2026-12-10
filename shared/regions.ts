export const SUPPORTED_REGIONS = [
  'us', 'gb', 'es', 'mx', 'br', 'ar', 'cl', 'co', 'pe', 'ca', 'au', 'jp', 'pl',
] as const;

export type RegionCode = (typeof SUPPORTED_REGIONS)[number];
