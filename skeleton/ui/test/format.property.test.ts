/**
 * Task 4.3, property DS12: a calendar date keeps its day in every time zone, and a load time is never described as
 * being in the future.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatDateTime, formatRelative } from "../src/format/dates";
import { formatMiles, formatNumber } from "../src/format/numbers";
import { FORMAT_LOCALE, LOCALES, type Locale } from "../src/messages/keys";

const RUNS = { numRuns: 200 } as const;
const locale = fc.constantFrom<Locale>(...LOCALES);

const calendarDate = fc
  .tuple(fc.integer({ min: 1900, max: 2100 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => ({ y, m, d, text: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` }));

describe("DS12: calendar dates", () => {
  it("show the same year, month and day, read back from the formatter's parts", () => {
    fc.assert(
      fc.property(calendarDate, locale, (date, loc) => {
        const text = formatCalendarDate(date.text, loc, "short");
        const expected = new Intl.DateTimeFormat(FORMAT_LOCALE[loc], { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
        const parts = expected.formatToParts(Date.UTC(date.y, date.m - 1, date.d));
        const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
        expect(get("year")).toBe(String(date.y));
        expect(get("day")).toBe(String(date.d));
        expect(text).toBe(expected.format(Date.UTC(date.y, date.m - 1, date.d)));
        expect(text).toContain(String(date.y));
        expect(text).toContain(String(date.d));
      }),
      RUNS,
    );
  });

  it("do not depend on the time zone of the process", () => {
    const original = process.env.TZ;
    try {
      const results = new Set<string>();
      for (const tz of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "America/New_York", "UTC", "Asia/Kolkata"]) {
        process.env.TZ = tz;
        results.add(formatCalendarDate("2026-11-23", "en"));
      }
      expect([...results]).toEqual(["Nov 23, 2026"]);
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it("reject text that is not a calendar date", () => {
    expect(() => formatCalendarDate("23/11/2026", "en")).toThrow("not YYYY-MM-DD");
  });

  it("read as English and Spanish dates", () => {
    expect(formatCalendarDate("2026-10-14", "en")).toBe("Oct 14, 2026");
    expect(formatCalendarDate("2026-10-14", "es")).toMatch(/14/);
    expect(formatCalendarDate("2026-10-14", "es", "long")).toMatch(/octubre/);
  });
});

const instant = fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2030, 0, 1) });

describe("DS12: relative load times", () => {
  it("are never in the future, whatever the clock", () => {
    fc.assert(
      fc.property(instant, instant, locale, (thenMs, nowMs, loc) => {
        const text = formatRelative(new Date(thenMs).toISOString(), new Date(nowMs), loc);
        expect(text.length).toBeGreaterThan(0);
        // English "in 3 days" and Spanish "dentro de 3 días" are the future forms
        expect(text).not.toMatch(/^in\s/i);
        expect(text).not.toMatch(/^dentro de/i);
        if (thenMs >= nowMs) {
          expect(text).toBe(new Intl.RelativeTimeFormat(FORMAT_LOCALE[loc], { numeric: "auto" }).format(0, "second"));
        }
      }),
      RUNS,
    );
  });

  it("read as 'ago' for a past time", () => {
    const now = new Date("2026-11-23T12:00:00Z");
    expect(formatRelative("2026-11-21T12:00:00Z", now, "en")).toBe("2 days ago");
    expect(formatRelative("2026-11-23T09:00:00Z", now, "en")).toBe("3 hours ago");
    expect(formatRelative("2026-11-23T11:45:00Z", now, "en")).toBe("15 minutes ago");
    expect(formatRelative("2026-11-23T11:59:50Z", now, "en")).toBe("now");
    expect(formatRelative("2026-11-20T12:00:00Z", now, "es")).toBe("hace 3 días");
    expect(formatRelative("2026-11-21T12:00:00Z", now, "es")).toBe("anteayer");
  });

  it("describe a time in the future as now", () => {
    expect(formatRelative("2026-11-25T12:00:00Z", new Date("2026-11-23T12:00:00Z"), "en")).toBe("now");
  });
});

describe("formatDateTime, formatNumber and formatMiles", () => {
  it("format a date and time in a named zone, UTC by default", () => {
    expect(formatDateTime("2026-11-23T20:30:00Z", "en")).toBe("Nov 23, 2026, 8:30 PM UTC");
    expect(formatDateTime("2026-11-23T20:30:00Z", "en", "America/New_York")).toBe("Nov 23, 2026, 3:30 PM EST");
    expect(() => formatDateTime("nope", "en")).toThrow("not a date-time");
  });

  it("format numbers and miles for the locale", () => {
    expect(formatNumber(1234567, "en")).toBe("1,234,567");
    expect(formatNumber(1234567, "es")).toMatch(/1[.,\u202f\u00a0 ]?234[.,\u202f\u00a0 ]?567/);
    expect(formatMiles(482.8, "en")).toBe("0.3");
    expect(formatMiles(1609.344 * 12, "en")).toBe("12.0");
  });
});

describe("TZ1: exact date-times name their zone (Bugfix load-time-zone)", () => {
  const zones = Intl.supportedValuesOf("timeZone");
  it("show the instant's year, month, day, hour and minute in the zone, then the zone's short name", () => {
    fc.assert(
      fc.property(fc.date({ min: new Date("1990-01-01T00:00:00Z"), max: new Date("2100-12-31T23:59:59Z"), noInvalidDate: true }), fc.constantFrom(...zones), locale, (when, zone, loc) => {
        const iso = when.toISOString();
        const text = formatDateTime(iso, loc, zone);
        // the expected parts come from a formatter built here with numeric fields, not from the code under test
        const parts = Object.fromEntries(
          new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23" })
            .formatToParts(when)
            .map((p) => [p.type, p.value]),
        );
        const name = new Intl.DateTimeFormat(FORMAT_LOCALE[loc], { timeZone: zone, timeZoneName: "short" }).formatToParts(when).find((p) => p.type === "timeZoneName")?.value;
        expect(name).toBeDefined();
        expect(text.endsWith(` ${name as string}`), `${text} ends with ${String(name)}`).toBe(true);
        expect(text).toContain(String(Number(parts.year)));
        expect(text).toContain(new Intl.DateTimeFormat(FORMAT_LOCALE[loc], { timeZone: zone, month: "short" }).format(when));
        expect(text).toContain(String(Number(parts.day)));
        expect(text).toContain(String(parts.minute).padStart(2, "0"));
        const hour24 = Number(parts.hour) % 24;
        const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
        expect(text).toMatch(new RegExp(`\\b${hour12}:${String(parts.minute).padStart(2, "0")}\\b`));
      }),
      RUNS,
    );
  });
});