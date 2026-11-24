import { describe, expect, it } from "vitest";
import { parseCity } from "../src/city";
import { checkMapping, type ConformanceInput } from "../src/conformance";
import { parseGlossary } from "../src/glossary";
import type { Column } from "../src/mapping";

const city = parseCity({
  key: "testcity",
  name: "Test City",
  region: "NY",
  timezone: "America/New_York",
  mapCentre: { lat: 40.7, lon: -73.9, zoom: 10 },
  apps: ["lease-check"],
  terms: { url: "https://example.org/terms", disclaimer: "As is." },
});
if (!city.ok) throw new Error("test city must be valid");

const mapping = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "violation",
  app: "lease-check",
  placeKind: "building",
  source: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: "https://data.example.org/d/abcd-1234" },
  place: { idScheme: "pid", idField: "pid" },
  fields: { sourceId: "id", eventDate: "date", description: "desc", status: "status", category: "cat" },
  status: { open: ["Open"], closed: ["Close"], default: "other" },
  severity: { rule: "none" },
  blockedFields: ["owner"],
  recordUrlTemplate: "https://example.org/b/{pid}",
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};

const columns: Column[] = ["id", "pid", "date", "desc", "status", "cat", "owner"].map((fieldName) => ({ fieldName, name: fieldName, dataTypeName: "text" }));
const sample = [
  { id: "1", pid: "P1", date: "2024-01-01", desc: "Leak", status: "Open", cat: "A" },
  { id: "2", pid: "P1", date: "2025-01-01", desc: "Mould", status: "Close", cat: "B" },
];
const glossary = parseGlossary({
  city: "testcity",
  entries: ["A", "B"].map((category) => ({
    datasetKey: "things",
    category,
    plain: { en: "x", es: "x" },
    sourceText: "x",
    reviewedBy: "",
    reviewed: false,
  })),
});
if (!glossary.ok) throw new Error("test glossary must be valid");

const input = (over: Partial<ConformanceInput> = {}): ConformanceInput => ({
  city: city.value,
  mappingJson: mapping,
  mappingFile: "cities/testcity/things.mapping.json",
  fileDatasetKey: "things",
  columns,
  sample,
  glossary: glossary.value,
  now: new Date("2026-11-23T20:00:00Z"),
  ...over,
});

const failing = (over: Partial<ConformanceInput>): number[] =>
  checkMapping(input(over))
    .filter((r) => !r.passed)
    .map((r) => r.check);

describe("checkMapping", () => {
  it("passes all eight checks for a good mapping", () => {
    expect(failing({})).toEqual([]);
  });

  it("check 1 fails for a schema error and skips the rest", () => {
    const results = checkMapping(input({ mappingJson: { ...mapping, kind: "nonsense" } }));
    expect(results.every((r) => !r.passed)).toBe(true);
    expect(results[1]?.problems[0]?.message).toContain("see check 1");
  });

  it("check 1 fails when the city or file name does not match", () => {
    expect(failing({ mappingJson: { ...mapping, city: "elsewhere" } })).toEqual([1]);
    expect(failing({ fileDatasetKey: "other" })).toEqual([1]);
    expect(failing({ mappingJson: { ...mapping, firstYear: 2030 } })).toContain(1);
  });

  it("check 2 names a missing column", () => {
    const results = checkMapping(input({ columns: columns.filter((c) => c.fieldName !== "cat") }));
    expect(results[1]?.passed).toBe(false);
    expect(results[1]?.problems[0]?.message).toContain('"cat"');
  });

  it("check 3 finds a blocked field in the saved sample", () => {
    const results = checkMapping(input({ sample: [{ ...sample[0], owner: "someone" }, sample[1] as object] as never }));
    expect(results[2]?.passed).toBe(false);
    expect(results[2]?.problems[0]?.path).toBe("sample[0]");
  });

  it("check 4 fails when the sample gives no records", () => {
    expect(failing({ sample: [{ id: "1", pid: "P1", date: "1990-01-01", desc: "x", status: "Open", cat: "A" }] })).toContain(4);
  });

  it("check 5 names a status value that is not classified", () => {
    const results = checkMapping(input({ sample: [...sample, { id: "3", pid: "P1", date: "2025-01-01", desc: "x", status: "Pending", cat: "A" }] }));
    expect(results[4]?.passed).toBe(false);
    expect(results[4]?.problems[0]?.message).toContain('"Pending"');
  });

  it("check 7 fails when a template placeholder is empty", () => {
    const results = checkMapping(input({ sample: [...sample, { id: "3", date: "2025-01-01", desc: "x", status: "Open", cat: "A", addr: "1 Main" }] }));
    expect(results[6]?.passed).toBe(true);
    const withAddress = { ...mapping, fields: { ...mapping.fields, address: "addr" } };
    const cols = [...columns, { fieldName: "addr", name: "addr", dataTypeName: "text" }];
    const failed = checkMapping(
      input({ mappingJson: withAddress, columns: cols, sample: [{ id: "3", date: "2025-01-01", desc: "x", status: "Open", cat: "A", addr: "1 Main" }] }),
    );
    expect(failed[6]?.passed).toBe(false);
  });

  it("check 8 names a category without a glossary entry", () => {
    const results = checkMapping(input({ sample: [...sample, { id: "3", pid: "P1", date: "2025-01-01", desc: "x", status: "Open", cat: "C" }] }));
    expect(results[7]?.passed).toBe(false);
    expect(results[7]?.problems[0]?.message).toContain('"C"');
  });
});
