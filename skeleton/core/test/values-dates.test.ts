import { describe, expect, it } from "vitest";
import { checkRecordDates, daysBetween, parseSourceDate, todayIn } from "../src/dates";
import { cell, parseCoordinates, parseNumber, readField } from "../src/values";

const NY = "America/New_York";

describe("cell and readField", () => {
  const row = { a: "  x  ", b: 7, c: null, d: { v: 1 }, e: "", f: true, g: "y" };

  it("reads text, numbers and booleans, and treats everything else as missing", () => {
    expect(cell(row, "a")).toBe("x");
    expect(cell(row, "b")).toBe("7");
    expect(cell(row, "f")).toBe("true");
    expect(cell(row, "c")).toBeUndefined();
    expect(cell(row, "d")).toBeUndefined();
    expect(cell(row, "e")).toBeUndefined();
    expect(cell(row, "missing")).toBeUndefined();
  });

  it("reads first and join references", () => {
    expect(readField(row, { first: ["c", "e", "g"] })).toBe("y");
    expect(readField(row, { join: ["a", "c", "g"], separator: "|" })).toBe("x|y");
    expect(readField(row, { join: ["a", "c", "g"], separator: "|" }, { keepEmptyParts: true })).toBe("x||y");
    expect(readField(row, { join: ["c", "e"], separator: "|" }, { keepEmptyParts: true })).toBeUndefined();
  });

  it("keeps the text of a single column unchanged apart from trimming", () => {
    expect(readField({ t: " A  B , C " }, "t")).toBe("A  B , C");
  });
});

describe("numbers and coordinates", () => {
  it("parses plain numbers only", () => {
    expect(parseNumber("12")).toEqual({ ok: true, value: 12 });
    expect(parseNumber("-1.5e2")).toEqual({ ok: true, value: -150 });
    expect(parseNumber("Infinity").ok).toBe(false);
    expect(parseNumber("12abc").ok).toBe(false);
    expect(parseNumber("").ok).toBe(false);
  });

  it("returns both coordinates or neither", () => {
    expect(parseCoordinates("40.79", "-73.96")).toEqual({ lat: 40.79, lon: -73.96 });
    expect(parseCoordinates("40.79", undefined)).toBeUndefined();
    expect(parseCoordinates("0", "0")).toBeUndefined();
    expect(parseCoordinates("91", "0")).toBeUndefined();
    expect(parseCoordinates("40", "abc")).toBeUndefined();
  });
});

describe("parseSourceDate", () => {
  it("keeps the date of a Socrata floating timestamp", () => {
    expect(parseSourceDate("2026-11-22T23:59:59.000", NY)).toEqual({ ok: true, date: "2026-11-22" });
    expect(parseSourceDate("2023-05-03", NY)).toEqual({ ok: true, date: "2023-05-03" });
  });

  it("converts zoned date-times and milliseconds to the city's date", () => {
    expect(parseSourceDate("2026-11-23T03:00:00Z", NY)).toEqual({ ok: true, date: "2026-11-22" });
    expect(parseSourceDate("2026-11-23T03:00:00+02:00", NY)).toEqual({ ok: true, date: "2026-11-22" });
    expect(parseSourceDate(String(Date.UTC(2026, 10, 23, 4, 59)), NY)).toEqual({ ok: true, date: "2026-11-22" });
    expect(parseSourceDate(String(Date.UTC(2026, 10, 23, 5, 0)), NY)).toEqual({ ok: true, date: "2026-11-23" });
  });

  it("accepts 29 February only in leap years", () => {
    expect(parseSourceDate("2024-02-29T00:00:00.000", NY).ok).toBe(true);
    expect(parseSourceDate("2023-02-29T00:00:00.000", NY).ok).toBe(false);
    expect(parseSourceDate("1900-02-29", NY).ok).toBe(false);
    expect(parseSourceDate("2000-02-29", NY).ok).toBe(true);
  });

  it("reads very old years as dates so the first-year rule can reject them", () => {
    expect(parseSourceDate("0217-07-05T00:00:00.000", NY)).toEqual({ ok: true, date: "0217-07-05" });
    expect(parseSourceDate("1900-01-01T00:00:00.000", NY)).toEqual({ ok: true, date: "1900-01-01" });
  });

  it("reads Boston's forms: a space before the time, and an hours-only offset (C27)", () => {
    expect(parseSourceDate("2026-11-19 14:25:05", NY)).toEqual({ ok: true, date: "2026-11-19" });
    expect(parseSourceDate("2018-03-20 14:54:25+00", NY)).toEqual({ ok: true, date: "2018-03-20" });
    expect(parseSourceDate("2018-03-21 02:00:00+00", NY)).toEqual({ ok: true, date: "2018-03-20" });
    expect(parseSourceDate("2018-03-21 02:00:00+0000", NY)).toEqual({ ok: true, date: "2018-03-20" });
    expect(parseSourceDate("2018-03-21T02:00:00-05", NY)).toEqual({ ok: true, date: "2018-03-21" });
  });

  it("rejects text that is not a date", () => {
    for (const bad of [
      "garbage",
      "2026-13-01",
      "2026-11-23T24:00:00",
      "2026-1-1",
      "23/11/2026",
      "2026-11-23T10:00:00+25:00",
      "2026-11-23  10:00:00",
      "2026-11-23 10:00:00+0",
      "2026-11-23 10:00:00+00:6",
      "2026-11-23 10:00:00+0060",
    ]) {
      expect(parseSourceDate(bad, NY).ok).toBe(false);
    }
  });
});

describe("checkRecordDates", () => {
  const now = new Date("2026-11-23T20:00:00Z");
  const today = todayIn(NY, now);
  const args = { closedText: undefined, isClosed: false, firstYear: 2007, timeZone: NY, today };

  it("gives the first failing reason in order", () => {
    expect(checkRecordDates({ ...args, eventText: undefined })).toMatchObject({ ok: false, reason: "invalid-date" });
    expect(checkRecordDates({ ...args, eventText: "2026-11-24T00:00:00.000" })).toMatchObject({ ok: false, reason: "future-date" });
    expect(checkRecordDates({ ...args, eventText: "1900-01-01T00:00:00.000" })).toMatchObject({ ok: false, reason: "before-first-year" });
    expect(checkRecordDates({ ...args, eventText: "2026-11-23T00:00:00.000" })).toEqual({ ok: true, eventDate: "2026-11-23" });
  });

  it("checks the closed date only for closed records", () => {
    expect(checkRecordDates({ ...args, eventText: "2020-01-01", closedText: "garbage", isClosed: false })).toEqual({ ok: true, eventDate: "2020-01-01" });
    expect(checkRecordDates({ ...args, eventText: "2020-01-01", closedText: "garbage", isClosed: true })).toMatchObject({ reason: "invalid-closed-date" });
    expect(checkRecordDates({ ...args, eventText: "2020-01-01", closedText: "2027-01-01", isClosed: true })).toMatchObject({ reason: "invalid-closed-date" });
    expect(checkRecordDates({ ...args, eventText: "2020-01-01", closedText: "2021-03-04T10:00:00.000", isClosed: true })).toEqual({
      ok: true,
      eventDate: "2020-01-01",
      closedDate: "2021-03-04",
    });
  });

  it("counts days between dates", () => {
    expect(daysBetween("2025-11-23", "2026-11-23")).toBe(365);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
  });
});
