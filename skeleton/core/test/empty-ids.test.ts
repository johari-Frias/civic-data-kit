import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findRepoRoot } from "../src/cities";
import { parseMapping, requestedColumns, type Mapping } from "../src/mapping";
import { normaliseBatch } from "../src/normalise";
import type { RawRow } from "../src/values";

const root = findRepoRoot(import.meta.dirname);
const CHICAGO = "America/Chicago";
const NOW = new Date("2026-12-04T12:00:00Z");
const LOADED_AT = "2026-12-04T06:00:00Z";

function chicagoFood(): { mapping: Mapping; sample: RawRow[] } {
  const parsed = parseMapping(JSON.parse(readFileSync(join(root, "cities", "chicago", "food-inspections.mapping.json"), "utf8")));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  const sample = JSON.parse(readFileSync(join(root, "cities", "chicago", "fixtures", "food-inspections.sample.json"), "utf8")) as RawRow[];
  return { mapping: parsed.value, sample };
}

const run = (mapping: Mapping, rows: RawRow[]) => normaliseBatch({ mapping, timezone: CHICAGO, rows, loadedAt: LOADED_AT, now: NOW });

describe("Chicago food inspections with licence 0", () => {
  const { mapping, sample } = chicagoFood();
  const base = sample[0] as RawRow;
  // Two different businesses that the city lists with licence 0, at two addresses.
  const first: RawRow = { ...base, inspection_id: "900001", license_: "0", dba_name: "FIRST TEST KITCHEN", aka_name: "FIRST TEST KITCHEN", address: "100 W TEST ST ", zip: "60601" };
  const second: RawRow = { ...base, inspection_id: "900002", license_: "0", dba_name: "SECOND TEST KITCHEN", aka_name: "SECOND TEST KITCHEN", address: "200 E SAMPLE AVE", zip: "60602" };

  it("never joins different businesses into the place chicago:license:0", () => {
    const result = run(mapping, [first, second]);
    expect(result.places.map((p) => p.placeId)).not.toContain("chicago:license:0");
    expect(result.records.map((r) => r.placeId)).toEqual(["chicago:addr:100 W TEST ST 60601", "chicago:addr:200 E SAMPLE AVE 60602"]);
    expect(result.places.map((p) => p.tradeName)).toEqual(["FIRST TEST KITCHEN", "SECOND TEST KITCHEN"]);
  });

  it("keeps building licence places from every other licence number", () => {
    const real = sample.find((r) => r.license_ === "2939260") as RawRow;
    const result = run(mapping, [real, first]);
    expect(result.records.map((r) => r.placeId)).toEqual(["chicago:license:2939260", "chicago:addr:100 W TEST ST 60601"]);
    expect(result.places[0]?.officialIds).toEqual({ license: "2939260" });
    expect(result.places[1]?.officialIds).toBeUndefined();
  });
});

const synthetic = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "inspection",
  app: "inspection-finder",
  placeKind: "business",
  source: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: "https://data.example.org/d/abcd-1234" },
  place: { idScheme: "lic", idField: "c_lic", emptyIdValues: ["0", "N/A"] },
  fields: { sourceId: "c_id", eventDate: "c_date", address: "c_addr", postcode: "c_zip", category: "c_cat", tradeName: "c_trade" },
  status: { open: [], closed: [], default: "other" },
  severity: { rule: "none" },
  blockedFields: ["c_owner"],
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};

function withPlace(place: Record<string, unknown>): unknown {
  return { ...synthetic, place: { ...synthetic.place, ...place } };
}

function parsed(json: unknown): Mapping {
  const result = parseMapping(json);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.value;
}

const problemsOf = (json: unknown) => {
  const result = parseMapping(json);
  return result.ok ? [] : result.problems;
};

const row = (values: RawRow): RawRow => ({ c_id: "1", c_date: "2026-01-02", c_cat: "Pass", c_addr: "1 MAIN ST", c_zip: "60601", c_trade: "A CAFE", ...values });

describe("place.emptyIdValues in the mapping schema", () => {
  it("accepts the key and trims its values", () => {
    expect(parsed(withPlace({ emptyIdValues: [" 0 ", "N/A"] })).place.emptyIdValues).toEqual(["0", "N/A"]);
  });

  it("is optional, and a mapping without it is unchanged", () => {
    const { emptyIdValues: _, ...place } = synthetic.place;
    expect(parsed({ ...synthetic, place }).place).toEqual({ idScheme: "lic", idField: "c_lic" });
  });

  it("rejects an empty list, an empty value and two values that are the same once folded", () => {
    expect(problemsOf(withPlace({ emptyIdValues: [] }))).toEqual([
      expect.objectContaining({ path: "place.emptyIdValues", message: expect.stringContaining("at least one value") }),
    ]);
    expect(problemsOf(withPlace({ emptyIdValues: ["0", "  "] }))).toEqual([expect.objectContaining({ path: "place.emptyIdValues[1]", message: "values must not be empty" })]);
    expect(problemsOf(withPlace({ emptyIdValues: ["n/a", " N/A"] }))).toEqual([
      expect.objectContaining({ path: "place.emptyIdValues", message: 'values "n/a" and "N/A" are the same value' }),
    ]);
  });

  it("rejects a value that is not text", () => {
    expect(problemsOf(withPlace({ emptyIdValues: [0] }))).toEqual([expect.objectContaining({ path: "place.emptyIdValues[0]" })]);
  });

  it("does not change the requested columns", () => {
    const { emptyIdValues: _, ...place } = synthetic.place;
    expect(requestedColumns(parsed(synthetic))).toEqual(requestedColumns(parsed({ ...synthetic, place })));
    expect(requestedColumns(parsed(synthetic))).toContain("c_lic");
  });
});

describe("normaliseBatch with place.emptyIdValues", () => {
  const m = parsed(synthetic);
  const go = (rows: RawRow[]) => normaliseBatch({ mapping: m, timezone: CHICAGO, rows, loadedAt: LOADED_AT, now: NOW });

  it("gives a listed value the address fallback, whatever its case and spacing, and as a number", () => {
    const result = go([row({ c_id: "1", c_lic: "0" }), row({ c_id: "2", c_lic: " n/a " }), row({ c_id: "3", c_lic: 0 }), row({ c_id: "4" })]);
    expect(result.records.map((r) => r.placeId)).toEqual(Array(4).fill("testcity:addr:1 MAIN ST 60601"));
    expect(result.places).toEqual([expect.objectContaining({ placeId: "testcity:addr:1 MAIN ST 60601", address: "1 MAIN ST", tradeName: "A CAFE" })]);
    expect(result.places[0]?.officialIds).toBeUndefined();
  });

  it("still builds a place ID from a value that is not listed", () => {
    const result = go([row({ c_lic: "00" }), row({ c_id: "2", c_lic: "10" })]);
    expect(result.records.map((r) => r.placeId)).toEqual(["testcity:lic:00", "testcity:lic:10"]);
    expect(result.places[0]?.officialIds).toEqual({ lic: "00" });
  });

  it("rejects a listed value with no address as no-place, and keeps the published value in the reject", () => {
    const result = go([row({ c_lic: "0", c_addr: " ", c_zip: undefined })]);
    expect(result.records).toEqual([]);
    expect(result.places).toEqual([]);
    expect(result.rejects).toEqual([
      expect.objectContaining({ position: 0, reason: "no-place", detail: 'c_lic "0" is an empty identifier value and the address is missing' }),
    ]);
    expect(result.rejects[0]?.row.c_lic).toBe("0");
  });

  it("keeps the old detail for a missing identifier", () => {
    expect(go([row({ c_addr: undefined, c_zip: undefined })]).rejects[0]?.detail).toBe("c_lic is missing and the address is missing");
  });

  it("reads the identifier column as published everywhere else", () => {
    const linked = parsed({ ...synthetic, fields: { ...synthetic.fields, sourceId: { join: ["c_lic", "c_id"], separator: "|" } }, recordUrlTemplate: "https://example.org/l/{c_lic}" });
    const [record] = normaliseBatch({ mapping: linked, timezone: CHICAGO, rows: [row({ c_lic: "0" })], loadedAt: LOADED_AT, now: NOW }).records;
    expect(record).toMatchObject({ id: "testcity:things:0|1", placeId: "testcity:addr:1 MAIN ST 60601", sourceUrl: "https://example.org/l/0" });
  });
});
