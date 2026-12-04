import { FORMAT_LOCALE, type Locale } from "../messages/keys";

const METERS_PER_MILE = 1609.344;

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(FORMAT_LOCALE[locale], options).format(value);
}

/** Miles with one decimal, for a distance given in meters ("0.3"). The unit comes from the catalogue. */
export function formatMiles(meters: number, locale: Locale): string {
  return formatNumber(meters / METERS_PER_MILE, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
