import { SUPPORTED_REGIONS, type RegionCode } from '@shared/regions';

export function defaultRegion(regionCode: string | null | undefined): RegionCode {
  const cc = regionCode?.toLowerCase();
  return SUPPORTED_REGIONS.find((r) => r === cc) ?? 'us';
}
