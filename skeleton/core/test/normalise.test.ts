import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findRepoRoot } from "../src/cities";
import { parseMapping, type Mapping } from "../src/mapping";
import { normaliseBatch } from "../src/normalise";
import type { RawRow } from "../src/values";

const root = findRepoRoot(import.meta.dirname);
const NY = "America/New_York";
const NOW = new Date("2026-11-23T20:00:00Z");
const LOADED_AT = "2026-11-23T06:00:00Z";

function load(datasetKey: string): { mapping: Mapping; sample: RawRow[] } {
  const parsed = parseMapping(JSON.parse(readFileSync(join(root, "cities", "nyc", `${datasetKey}.mapping.json`), "utf8")));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  const sample = JSON.parse(readFileSync(join(root, "cities", "nyc", "fixtures", `${datasetKey}.sample.json`), "utf8")) as RawRow[];
  return { mapping: parsed.value, sample };
}

const run = (mapping: Mapping, rows: RawRow[]) => normaliseBatch({ mapping, timezone: NY, rows, loadedAt: LOADED_AT, now: NOW });

describe("normaliseBatch with New York restaurant rows", () => {
  const { mapping, sample } = load("restaurant-inspections");

  it("rejects the 1900-01-01 placeholder but still builds the restaurant's place", () => {
    const placeholder = sample.find((r) => r.camis === "50189238") as RawRow;
    const result = run(mapping, [placeholder]);
    expect(result.records).toEqual([]);
    expect(result.rejects[0]).toMatchObject({ reason: "before-first-year", position: 0 });
    expect(result.rejects[0]?.detail).toContain("1900-01-01T00:00:00.000");
    expect(result.places).toEqual([expect.objectContaining({ placeId: "nyc:camis:50189238", kind: "business" })]);
  });

  it("rejects an exact duplicate row and keeps the first", () => {
    const row = sample.find((r) => typeof r.violation_code === "string") as RawRow;
    const result = run(mapping, [row, { ...row }]);
    expect(result.records).toHaveLength(1);
    expect(result.rejects).toEqual([expect.objectContaining({ position: 1, reason: "duplicate", duplicateOf: 0 })]);
  });

  it("builds a record with trade name, grade, score, severity and the restaurant's page", () => {
    const row = sample.find((r) => r.camis === "41147913" && r.violation_code === "04H") as RawRow;
    const [record] = run(mapping, [row]).records;
    expect(record).toMatchObject({
      id: `nyc:restaurant-inspections:41147913|${String(row.inspection_date)}|${String(row.inspection_type)}|04H`,
      placeId: "nyc:camis:41147913",
      severity: "high",
      sourceSeverityLabel: "Critical",
      status: "other",
      category: "04H",
      score: Number(row.score),
      sourceUrl: "https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/41147913",
    });
    const [place] = run(mapping, [row]).places;
    expect(place).toMatchObject({ tradeName: "SUBWAY", locality: "Manhattan", officialIds: { camis: "41147913", bin: "1052386", bbl: "1016540002" } });
  });

  it("uses the action text when an inspection found no violations", () => {
    const row = sample.find((r) => r.violation_code === undefined && typeof r.action === "string" && r.action.startsWith("No violations")) as RawRow;
    const [record] = run(mapping, [row]).records;
    expect(record?.description).toBe(row.action);
    expect(record?.category).toBeUndefined();
  });

  it("never reads the blocked phone column", () => {
    const row = { ...(sample[0] as RawRow), phone: "2125550123" };
    expect(JSON.stringify(run(mapping, [row]))).not.toContain("2125550123");
  });
});

describe("normaliseBatch with New York violation rows", () => {
  const { mapping, sample } = load("housing-violations");

  it("keeps no description, takes wording from the order number, and links to HPD's building page", () => {
    const result = run(mapping, sample);
    expect(result.records.length + result.rejects.length).toBe(sample.length);
    for (const r of result.records) {
      expect(r.description).toBeUndefined();
      expect(r.category).toMatch(/^\d+$/);
      expect(r.sourceUrl).toMatch(/^https:\/\/hpdonline\.nyc\.gov\/hpdonline\/building\/\d+\/overview$/);
      expect(["C", "B", "A", "I"]).toContain(r.sourceSeverityLabel);
    }
    const classC = result.records.find((r) => r.sourceSeverityLabel === "C");
    expect(classC?.severity).toBe("high");
  });

  it("joins violations and complaints for the same HPD building to one place ID", () => {
    const complaints = load("housing-complaints");
    const v = run(mapping, sample).places.map((p) => p.placeId);
    const c = run(complaints.mapping, complaints.sample).places.map((p) => p.placeId);
    expect(v.filter((id) => c.includes(id)).length).toBeGreaterThan(0);
  });

  it("rejects a row with no order number, because it would have no wording", () => {
    const row = { ...(sample[0] as RawRow), ordernumber: null };
    expect(run(mapping, [row]).rejects[0]).toMatchObject({ reason: "no-description" });
  });

  it("never reads the blocked novdescription or apartment columns", () => {
    const row = { ...(sample[0] as RawRow), novdescription: "PRIVATE TEXT 555-0100", apartment: "9Z" };
    const json = JSON.stringify(run(mapping, [row]));
    expect(json).not.toContain("PRIVATE TEXT");
    expect(json).not.toContain("9Z");
  });
});

describe("normaliseBatch with New York complaint rows", () => {
  const { mapping, sample } = load("housing-complaints");

  it("joins records to the HPD building, keeps HPD's label and leaves severity unknown", () => {
    const result = run(mapping, sample);
    expect(result.records.length + result.rejects.length).toBe(sample.length);
    const first = result.records[0];
    expect(first?.placeId).toMatch(/^nyc:hpd-building:\d+$/);
    expect(first?.severity).toBe("unknown");
    expect(["EMERGENCY", "NON EMERGENCY", "IMMEDIATE EMERGENCY", "HAZARDOUS", "REFERRAL"]).toContain(first?.sourceSeverityLabel);
  });

  it("sets the closed date only on closed records", () => {
    for (const r of run(mapping, sample).records) {
      if (r.status === "closed") expect(r.closedDate).toBeDefined();
      else expect(r.closedDate).toBeUndefined();
    }
  });

  it("leaves coordinates out of a place that has none and falls back to the dataset page", () => {
    const row = { ...(sample[0] as RawRow) };
    delete row.latitude;
    const result = run(mapping, [row]);
    expect(result.places[0]?.lat).toBeUndefined();
    expect(result.places[0]?.lon).toBeUndefined();
    expect(result.records[0]?.sourceUrl).toBe("https://data.cityofnewyork.us/d/ygpa-z7cr");
  });

  it("takes each place field from the first row that has it", () => {
    const a: RawRow = { ...(sample[0] as RawRow), latitude: null, longitude: null };
    const b = { ...(sample[1] as RawRow), problem_id: "999999999", building_id: a.building_id, latitude: "40.5", longitude: "-73.9" };
    const result = run(mapping, [a, b]);
    expect(result.places).toHaveLength(1);
    expect(result.places[0]).toMatchObject({ lat: 40.5, lon: -73.9 });
  });

  it("rejects a row with no place identity", () => {
    const row = { ...(sample[0] as RawRow), building_id: null, house_number: null, street_name: null };
    expect(run(mapping, [row]).rejects[0]?.reason).toBe("no-place");
  });
});
