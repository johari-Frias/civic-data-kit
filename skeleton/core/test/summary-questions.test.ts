import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { anyStale, datasetAgeDays, isStale } from "../src/freshness";
import { SEVERITIES, type CivicRecord, type Place } from "../src/model";
import { questionsFor } from "../src/questions";
import { summarise } from "../src/summary";
import { LOADED_AT, NOW, RUNS, recordsArb } from "./arbitraries";

const NY = "America/New_York";
const P1 = "testcity:pid:P1";

function rec(id: string, over: Partial<CivicRecord>): CivicRecord {
  return {
    id,
    city: "testcity",
    datasetKey: "things",
    kind: "violation",
    placeId: P1,
    eventDate: "2026-01-01",
    status: "open",
    severity: "medium",
    description: "text",
    sourceUrl: "https://data.example.org/d/abcd-1234",
    loadedAt: LOADED_AT,
    ...over,
  };
}

const building: Place = { placeId: P1, city: "testcity", kind: "building", address: "1 MAIN ST", normalisedAddress: "1 MAIN ST" };

describe("summarise", () => {
  const context = { dataLoadedAt: LOADED_AT, stale: true };

  it("breaks ties for the most recent record by the greater ID, and fills empty years", () => {
    const s = summarise(P1, [rec("a", { eventDate: "2022-05-01" }), rec("c", { eventDate: "2024-05-01" }), rec("b", { eventDate: "2024-05-01" })], context);
    expect(s.mostRecent).toEqual({ id: "c", eventDate: "2024-05-01" });
    expect(s.byYear).toEqual([
      { year: 2022, count: 1 },
      { year: 2023, count: 0 },
      { year: 2024, count: 2 },
    ]);
    expect(s.stale).toBe(true);
  });

  it("handles a place with no records", () => {
    const s = summarise(P1, [], context);
    expect(s).toMatchObject({ total: 0, open: 0, closed: 0, byYear: [] });
    expect(s.mostRecent).toBeUndefined();
  });

  it("Property P6: summary counts equal the matching records", () => {
    fc.assert(
      fc.property(recordsArb, fc.constantFrom(P1, "testcity:pid:P2", "nowhere"), (records, placeId) => {
        const own = records.filter((r) => r.placeId === placeId);
        const s = summarise(placeId, records, context);
        expect(s.total).toBe(own.length);
        expect(s.open).toBe(own.filter((r) => r.status === "open").length);
        expect(s.closed).toBe(own.filter((r) => r.status === "closed").length);
        expect(SEVERITIES.reduce((n, sev) => n + s.bySeverity[sev].open, 0)).toBe(s.open);
        expect(SEVERITIES.reduce((n, sev) => n + s.bySeverity[sev].closed, 0)).toBe(s.closed);
        expect(s.byYear.reduce((n, y) => n + y.count, 0)).toBe(s.total);
      }),
      RUNS,
    );
  });
});

describe("freshness", () => {
  const now = new Date("2026-11-23T00:00:00Z");

  it("measures age from the source update when known, else from the load time", () => {
    expect(datasetAgeDays({ sourceUpdatedAt: "2026-11-20T00:00:00Z", loadedAt: "2026-11-22T00:00:00Z", now })).toBe(3);
    expect(datasetAgeDays({ loadedAt: "2026-11-22T00:00:00Z", now })).toBe(1);
  });

  it("is not stale at exactly the threshold", () => {
    expect(isStale({ loadedAt: "2026-11-16T00:00:00Z", staleAfterDays: 7, now })).toBe(false);
    expect(isStale({ loadedAt: "2026-11-15T23:59:00Z", staleAfterDays: 7, now })).toBe(true);
    expect(anyStale([false, true])).toBe(true);
    expect(anyStale([])).toBe(false);
  });
});

describe("questionsFor", () => {
  const ctx = { timezone: NY, now: NOW };

  it("applies each rule in a fixed order", () => {
    const records = [
      rec("v1", { severity: "high", eventDate: "2024-03-01", category: "HEAT" }),
      rec("v2", { severity: "low", eventDate: "2026-06-01", category: "HEAT" }),
      rec("v3", { status: "closed", eventDate: "2026-07-01", category: "HEAT" }),
      rec("c1", { kind: "complaint", status: "closed", eventDate: "2026-10-01", category: "PLUMBING" }),
    ];
    const q = questionsFor(building, records, ctx);
    expect(q.map((x) => x.ruleId)).toEqual(["open-serious", "open-other", "open-over-a-year", "repeated-category", "recent-complaints"]);
    expect(q[2]).toEqual({ ruleId: "open-over-a-year", params: { count: 1, oldestYear: 2024 }, recordIds: ["v1"] });
    expect(q[3]).toEqual({ ruleId: "repeated-category", params: { category: "HEAT", count: 3 }, recordIds: ["v1", "v2", "v3"] });
  });

  it("keeps at most three repeated categories, by count and then name", () => {
    const records = ["D", "C", "B", "A"].flatMap((cat, i) =>
      Array.from({ length: 3 + (cat === "D" ? 1 : 0) }, (_, j) => rec(`${cat}${i}${j}`, { status: "closed", category: cat, eventDate: "2026-01-02" })),
    );
    const repeated = questionsFor(building, records, ctx).filter((x) => x.ruleId === "repeated-category");
    expect(repeated.map((x) => x.params.category)).toEqual(["D", "A", "B"]);
  });

  it("gives businesses and places without records no questions", () => {
    expect(questionsFor({ ...building, kind: "business" }, [rec("v1", {})], ctx)).toEqual([]);
    expect(questionsFor(building, [], ctx)).toEqual([]);
  });

  it("Property P11: questions are grounded in the place's own records", () => {
    fc.assert(
      fc.property(recordsArb, (records) => {
        const q = questionsFor(building, records, ctx);
        const own = new Set(records.filter((r) => r.placeId === P1).map((r) => r.id));
        if (own.size === 0) expect(q).toEqual([]);
        for (const question of q) {
          expect(question.recordIds.length).toBeGreaterThan(0);
          for (const id of question.recordIds) expect(own.has(id)).toBe(true);
        }
        expect(questionsFor(building, records, ctx)).toEqual(q);
      }),
      RUNS,
    );
  });
});
