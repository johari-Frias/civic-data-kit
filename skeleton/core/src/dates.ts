/**
 * Date parsing and checks. All functions are pure: the current time and the
 * city timezone are always passed in.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/**
 * A date-time with `T` or one space between date and time (Boston writes `2026-11-19 14:25:05`),
 * and an optional zone: `Z`, `±HH:mm`, `±HHmm` or `±HH` (Boston writes `+00`).
 */
const DATE_TIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/;
const MILLIS_RE = /^-?\d{10,13}$/;
const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isCalendarDay(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= 0 &&
    year <= 9999 &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

/** True when `text` is `YYYY-MM-DD` and names a real calendar day. */
export function isCalendarDate(text: string): boolean {
  const m = DATE_RE.exec(text);
  return m !== null && isCalendarDay(Number(m[1]), Number(m[2]), Number(m[3]));
}

export function formatDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isKnownTimezone(timeZone: string): boolean {
  if (timeZone.trim() === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Milliseconds since 1970-01-01 UTC for a UTC wall-clock time. Works for years below 100. */
function utcMillis(y: number, mo: number, d: number, h = 0, mi = 0, s = 0, ms = 0): number {
  const dt = new Date(0);
  dt.setUTCFullYear(y, mo - 1, d);
  dt.setUTCHours(h, mi, s, ms);
  return dt.getTime();
}

const YEAR_1000_UTC = utcMillis(1000, 1, 1);
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, f);
  }
  return f;
}

/**
 * The calendar date of an instant in a timezone.
 * Instants before the year 1000 UTC use the UTC date: such dates are always
 * before any dataset's first year, and calendar formatting of very old years
 * differs between platforms.
 */
export function dateInZone(epochMillis: number, timeZone: string): string {
  const dt = new Date(epochMillis);
  if (epochMillis < YEAR_1000_UTC) {
    return formatDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  const parts = formatterFor(timeZone).formatToParts(dt);
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  return formatDate(get("year"), get("month"), get("day"));
}

/** Today's date in the city timezone. */
export function todayIn(timeZone: string, now: Date): string {
  return dateInZone(now.getTime(), timeZone);
}

export type ParsedDate = { ok: true; date: string } | { ok: false };

/**
 * Reads a date as a source publishes it.
 * - `YYYY-MM-DD` is used as it is.
 * - A date-time with no zone keeps its own date.
 * - A date-time with `Z` or an offset, and a millisecond count, are converted to the date in `timeZone`.
 */
export function parseSourceDate(text: string, timeZone: string): ParsedDate {
  const t = text.trim();
  const d = DATE_RE.exec(t);
  if (d !== null) {
    const [y, mo, da] = [Number(d[1]), Number(d[2]), Number(d[3])];
    return isCalendarDay(y, mo, da) ? { ok: true, date: formatDate(y, mo, da) } : { ok: false };
  }
  const m = DATE_TIME_RE.exec(t);
  if (m !== null) {
    const [y, mo, da, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
    const s = m[6] === undefined ? 0 : Number(m[6]);
    if (!isCalendarDay(y, mo, da) || h > 23 || mi > 59 || s > 59) return { ok: false };
    const zone = m[8];
    if (zone === undefined) return { ok: true, date: formatDate(y, mo, da) };
    let offsetMinutes = 0;
    if (zone !== "Z") {
      const oh = Number(zone.slice(1, 3));
      const minutes = zone.slice(3).replace(":", "");
      const om = minutes === "" ? 0 : Number(minutes);
      if (oh > 23 || om > 59) return { ok: false };
      offsetMinutes = (zone.startsWith("-") ? -1 : 1) * (oh * 60 + om);
    }
    const fraction = m[7] === undefined ? 0 : Math.floor(Number(`0.${m[7]}`) * 1000);
    const instant = utcMillis(y, mo, da, h, mi, s, fraction) - offsetMinutes * 60_000;
    return { ok: true, date: dateInZone(instant, timeZone) };
  }
  if (MILLIS_RE.test(t)) {
    return { ok: true, date: dateInZone(Number(t), timeZone) };
  }
  return { ok: false };
}

export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/** Whole days from `earlier` to `later`, both `YYYY-MM-DD`. */
export function daysBetween(earlier: string, later: string): number {
  const toMillis = (s: string): number => utcMillis(Number(s.slice(0, 4)), Number(s.slice(5, 7)), Number(s.slice(8, 10)));
  return Math.round((toMillis(later) - toMillis(earlier)) / MS_PER_DAY);
}

export type DateReason = "invalid-date" | "future-date" | "before-first-year" | "invalid-closed-date";

export type DateCheck =
  | { ok: true; eventDate: string; closedDate?: string }
  | { ok: false; reason: DateReason; value: string | undefined; field: "eventDate" | "closedDate" };

/**
 * The ordered date checks of the normaliser. The first failure gives the reason.
 * The closed date is read only when the record is closed.
 */
export function checkRecordDates(args: {
  eventText: string | undefined;
  closedText: string | undefined;
  isClosed: boolean;
  firstYear: number;
  timeZone: string;
  today: string;
}): DateCheck {
  const { eventText, closedText, isClosed, firstYear, timeZone, today } = args;
  if (eventText === undefined) return { ok: false, reason: "invalid-date", value: undefined, field: "eventDate" };
  const event = parseSourceDate(eventText, timeZone);
  if (!event.ok) return { ok: false, reason: "invalid-date", value: eventText, field: "eventDate" };
  if (event.date > today) return { ok: false, reason: "future-date", value: eventText, field: "eventDate" };
  if (yearOf(event.date) < firstYear) return { ok: false, reason: "before-first-year", value: eventText, field: "eventDate" };
  if (!isClosed || closedText === undefined) return { ok: true, eventDate: event.date };
  const closed = parseSourceDate(closedText, timeZone);
  if (!closed.ok || closed.date > today || yearOf(closed.date) < firstYear) {
    return { ok: false, reason: "invalid-closed-date", value: closedText, field: "closedDate" };
  }
  return { ok: true, eventDate: event.date, closedDate: closed.date };
}
