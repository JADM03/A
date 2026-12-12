import { getLocales } from 'expo-localization';

/** Formats an amount in cents (as Steam reports prices); the locale defaults to the device's. */
export function formatMoney(cents: number, currency: string, locale?: string): string {
  const tag = locale ?? getLocales()[0]?.languageTag ?? 'en-US';
  return new Intl.NumberFormat(tag, { style: 'currency', currency }).format(cents / 100);
}

/** Playback speed label in the app language: 0.5 -> '0.5x' (en) or '0,5x' (es). */
export function formatSpeed(speed: number, language: string): string {
  return `${new Intl.NumberFormat(language).format(speed)}x`;
}
