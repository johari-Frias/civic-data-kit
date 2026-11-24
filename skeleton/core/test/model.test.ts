import { describe, expect, it } from "vitest";
import { CivicRecordSchema, PlaceSchema, SummarySchema } from "../src/model";
import { problemsFromZod } from "../src/result";

const record = {
  id: "nyc:housing-complaints:1",
  city: "nyc",
  datasetKey: "housing-complaints",
  kind: "complaint",
  placeId: "nyc:hpd-building:9176",
  eventDate: "2024-02-29",
  status: "open",
  severity: "unknown",
  description: "HEATING / HEAT",
  sourceUrl: "https://data.cityofnewyork.us/d/ygpa-z7cr",
  loadedAt: "2026-11-23T06:00:00Z",
};

const paths = (schema: { safeParse: (v: unknown) => { success: boolean; error?: unknown } }, value: unknown): string[] => {
  const parsed = schema.safeParse(value);
  if (parsed.success) return [];
  return problemsFromZod(parsed.error as never).map((p) => p.path);
};

describe("CivicRecordSchema", () => {
  it("accepts a valid record, including grade", () => {
    expect(CivicRecordSchema.safeParse({ ...record, grade: "A", score: 12 }).success).toBe(true);
  });

  it("rejects each kind of invalid field with its path", () => {
    expect(paths(CivicRecordSchema, { ...record, eventDate: "2026-02-30" })).toEqual(["eventDate"]);
    expect(paths(CivicRecordSchema, { ...record, status: "pending" })).toEqual(["status"]);
    expect(paths(CivicRecordSchema, { ...record, severity: "critical" })).toEqual(["severity"]);
    expect(paths(CivicRecordSchema, { ...record, sourceUrl: "http://example.org" })).toEqual(["sourceUrl"]);
    expect(paths(CivicRecordSchema, { ...record, loadedAt: "2026-11-23T06:00:00" })).toEqual(["loadedAt"]);
    expect(paths(CivicRecordSchema, { ...record, description: "" })).toEqual(["description"]);
  });

  it("rejects unknown keys", () => {
    expect(CivicRecordSchema.safeParse({ ...record, owner: "x" }).success).toBe(false);
  });
});

describe("PlaceSchema", () => {
  const place = { placeId: "nyc:camis:1", city: "nyc", kind: "business", address: "1 MAIN ST", normalisedAddress: "1 MAIN ST" };

  it("accepts locality and postcode", () => {
    expect(PlaceSchema.safeParse({ ...place, locality: "Manhattan", postcode: "10025" }).success).toBe(true);
  });

  it("rejects coordinates out of range and a negative unit count", () => {
    expect(paths(PlaceSchema, { ...place, lat: 91 })).toEqual(["lat"]);
    expect(paths(PlaceSchema, { ...place, unitCount: -1 })).toEqual(["unitCount"]);
  });
});

describe("SummarySchema", () => {
  it("requires all five severities", () => {
    const counts = { open: 0, closed: 0 };
    const summary = {
      placeId: "p",
      total: 0,
      open: 0,
      closed: 0,
      bySeverity: { high: counts, medium: counts, low: counts, info: counts },
      byYear: [],
      dataLoadedAt: "2026-11-23T06:00:00Z",
      stale: false,
    };
    expect(paths(SummarySchema, summary)).toEqual(["bySeverity.unknown"]);
  });
});
