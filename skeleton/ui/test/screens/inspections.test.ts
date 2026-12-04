/**
 * inspection-finder task 9.1: `inspectionsOf` and `seriousOf` on worked examples (design.md "Inspections"). The
 * properties IF1 to IF3 cover every input; these cases pin the behaviour the design names.
 */
import type { CivicRecord } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { inspectionsOf, seriousOf } from "../../src/screens/report/inspections";

function record(id: string, eventDate: string, extra: Partial<CivicRecord> = {}): CivicRecord {
  return { id, city: "nyc", datasetKey: "restaurant-inspections", kind: "inspection", placeId: "nyc:camis:1", eventDate, status: "other", severity: "low", sourceUrl: `https://records.example.org/${id}`, loadedAt: "2026-12-03T10:00:00Z", ...extra };
}

describe("inspectionsOf", () => {
  it("groups records by date, newest first, with each date's records ordered by id", () => {
    const got = inspectionsOf([record("b", "2025-01-07"), record("c", "2026-01-22"), record("a", "2026-01-22")]);
    expect(got.map((i) => [i.eventDate, i.records.map((r) => r.id)])).toEqual([
      ["2026-01-22", ["a", "c"]],
      ["2025-01-07", ["b"]],
    ]);
    expect(got[0]?.sourceUrl).toBe("https://records.example.org/a");
  });

  it("keeps every distinct result and grade of a date, unchanged and in record order, and adds nothing for a missing value", () => {
    const [latest] = inspectionsOf([
      record("r3", "2026-11-30", { result: "Pass w/ Conditions" }),
      record("r1", "2026-11-30", { result: "Fail", grade: "B" }),
      record("r2", "2026-11-30", { result: "Fail", grade: "Grade pending" }),
      record("r4", "2026-11-30", { grade: "B" }),
      record("r5", "2026-11-30", { result: "fail" }),
    ]);
    expect(latest?.results).toEqual(["Fail", "Pass w/ Conditions", "fail"]);
    expect(latest?.grades).toEqual(["B", "Grade pending"]);
  });

  it("gives no inspection for no records, and empty lists for a date with no result or grade", () => {
    expect(inspectionsOf([])).toEqual([]);
    expect(inspectionsOf([record("x", "2024-02-01")])[0]).toMatchObject({ results: [], grades: [] });
  });
});

describe("seriousOf", () => {
  it("keeps the records of shared severity high, newest first, then by id", () => {
    const got = seriousOf([
      record("b", "2025-01-07", { severity: "high" }),
      record("z", "2026-01-22", { severity: "high" }),
      record("a", "2026-01-22", { severity: "high" }),
      record("m", "2026-02-01", { severity: "medium" }),
      record("i", "2026-03-01", { severity: "info" }),
    ]);
    expect(got.map((r) => r.id)).toEqual(["a", "z", "b"]);
    expect(seriousOf([record("l", "2026-01-01")])).toEqual([]);
  });
});
