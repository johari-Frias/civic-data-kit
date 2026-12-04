import { FORMAT_LOCALE, type Locale } from "../messages/keys";

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Formats a calendar date (`YYYY-MM-DD`) as that same day in every time zone: the date is read as UTC midnight and
 * formatted in UTC, so the day never shifts (requirement 6.6, DS12).
 */
export function formatCalendarDate(date: string, locale: Locale, style: "short" | "long" = "short"): string {
  const m = CALENDAR_DATE.exec(date);
  if (m === null) throw new Error(`formatCalendarDate: "${date}" is not YYYY-MM-DD`);
  const utc = new Date(0);
  utc.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  utc.setUTCHours(0, 0, 0, 0);
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], {
    year: "numeric",
    month: style === "short" ? "short" : "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(utc);
}

/** The month and year of a calendar date (`YYYY-MM-DD`), read in UTC so the month never shifts: "November 2026". */
export function formatMonthYear(date: string, locale: Locale): string {
  const m = CALENDAR_DATE.exec(date);
  if (m === null) throw new Error(`formatMonthYear: "${date}" is not YYYY-MM-DD`);
  const utc = new Date(0);
  utc.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, 1);
  utc.setUTCHours(0, 0, 0, 0);
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], { year: "numeric", month: "long", timeZone: "UTC" }).format(utc);
}

/**
 * A date and time in the given time zone (UTC by default), followed by the zone's short name, for example
 * "Nov 23, 2026, 3:30 PM EST" (Bugfix `load-time-zone`). The fields are named one by one because `Intl` does not allow
 * `timeZoneName` together with `dateStyle` or `timeStyle`.
 */
export function formatDateTime(iso: string, locale: Locale, timeZone = "UTC"): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) throw new Error(`formatDateTime: "${iso}" is not a date-time`);
  return new Intl.DateTimeFormat(FORMAT_LOCALE[locale], { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone }).format(when);
}

const UNITS: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: "year", seconds: 31_536_000 },
  { unit: "month", seconds: 2_592_000 },
  { unit: "day", seconds: 86_400 },
  { unit: "hour", seconds: 3_600 },
  { unit: "minute", seconds: 60 },
];

/**
 * How long ago a time was, relative to `now`: "2 days ago". The difference is clamped at zero, so a time that is
 * ahead of `now` (a clock that differs from the server's) reads as "now" and never as in the future (DS12).
 */
export function formatRelative(iso: string, now: Date, locale: Locale): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) throw new Error(`formatRelative: "${iso}" is not a date-time`);
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  const rtf = new Intl.RelativeTimeFormat(FORMAT_LOCALE[locale], { numeric: "auto" });
  for (const { unit, seconds: size } of UNITS) {
    if (seconds >= size) return rtf.format(-Math.floor(seconds / size), unit);
  }
  return rtf.format(0, "second");
}
