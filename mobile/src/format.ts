import { getLocales } from 'expo-localization';

/** Formats an amount in cents (as Steam reports prices); the locale defaults to the device's. */
export function formatMoney(cents: number, currency: string, locale?: string): string {
  const tag = locale ?? getLocales()[0]?.languageTag ?? 'en-US';
  return new Intl.NumberFormat(tag, { style: 'currency', currency }).format(cents / 100);
}
