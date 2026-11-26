/**
 * A test city and mapping over the fake portals' columns, for the snapshot, `snapshot:save` and live driver tests,
 * and a writer for a temporary city folder. Every value here is test data; none is a fact about a real city.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseCity, parseMapping, type City, type Column, type Mapping } from "@civic-data-kit/core";
import { onTestFinished } from "vitest";
import type { Source } from "../src/types";
import { FAKE_SOURCES, kitTypeOf, type LogicalColumn } from "./fake-portals";

export const TEST_CITY_KEY = "testcity";

/** fake: a city for the tests. */
export const TEST_CITY_JSON = {
  key: TEST_CITY_KEY,
  name: "Test City",
  region: "TC",
  timezone: "America/New_York",
  mapCentre: { lat: 40.7, lon: -74, zoom: 10 },
  apps: ["lease-check", "inspection-finder"],
  terms: { url: "https://www.example.org/terms", disclaimer: "fake: the portal's disclaimer." },
};

export function testCity(overrides: Partial<typeof TEST_CITY_JSON> = {}): City {
  const parsed = parseCity({ ...TEST_CITY_JSON, ...overrides });
  if (!parsed.ok) throw new Error(`testCity: ${JSON.stringify(parsed.problems)}`);
  return parsed.value;
}

/** The columns of the test mapping, as the fake portals serve them. */
export const TEST_TABLE_COLUMNS: LogicalColumn[] = [
  { name: "rec_id", kind: "text" },
  { name: "place_id", kind: "text" },
  { name: "house", kind: "text" },
  { name: "street", kind: "text", label: "Street name" },
  { name: "boro", kind: "text" },
  { name: "zip", kind: "text" },
  { name: "event_date", kind: "date" },
  { name: "status", kind: "text" },
  { name: "cat", kind: "text" },
  { name: "descr", kind: "text" },
  { name: "owner_name", kind: "text" },
];

/** The column list the adapters give for `TEST_TABLE_COLUMNS`. */
export const TEST_COLUMN_LIST: Column[] = TEST_TABLE_COLUMNS.map((c) => ({ fieldName: c.name, name: c.label ?? c.name, dataTypeName: kitTypeOf(c) }));

/** The test mapping's JSON. `owner_name` is blocked. */
export function testMappingJson(overrides: { datasetKey?: string; source?: Source; app?: string; idScheme?: string } = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    city: TEST_CITY_KEY,
    datasetKey: overrides.datasetKey ?? "things",
    kind: "violation",
    app: overrides.app ?? "lease-check",
    placeKind: "building",
    source: overrides.source ?? FAKE_SOURCES.socrata,
    place: { idScheme: overrides.idScheme ?? "pid", idField: "place_id" },
    fields: {
      sourceId: "rec_id",
      eventDate: "event_date",
      description: "descr",
      address: { join: ["house", "street"], separator: " " },
      locality: "boro",
      postcode: "zip",
      status: "status",
      category: "cat",
    },
    status: { open: ["OPEN"], closed: ["CLOSE"], default: "other" },
    severity: { rule: "none" },
    blockedFields: ["owner_name"],
    privacyReview: [{ column: "descr", reason: "fake: generated test text, never a person's details." }],
    firstYear: 2000,
    freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
  };
}

export function testMapping(overrides: Parameters<typeof testMappingJson>[0] = {}): Mapping {
  const parsed = parseMapping(testMappingJson(overrides));
  if (!parsed.ok) throw new Error(`testMapping: ${JSON.stringify(parsed.problems)}`);
  return parsed.value;
}

/** The snapshots folder of a city under a repository root. */
export function snapshotsDir(root: string, city: string): string {
  return join(root, "cities", city, "snapshots");
}

/** Writes a JSON file, making its folder. */
export function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

/**
 * A temporary repository root holding `cities/testcity/` with `city.json`, an empty glossary and, for each mapping,
 * its mapping file, its saved column list and an empty sample, so that core's `loadCity` reads it. Removed when the
 * test ends.
 */
export function tempCityRoot(mappings: ReadonlyArray<Record<string, unknown>> = [testMappingJson()], columns: readonly Column[] = TEST_COLUMN_LIST): string {
  const root = mkdtempSync(join(tmpdir(), "cdk-snapshots-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "cities", TEST_CITY_KEY);
  writeJson(join(dir, "city.json"), TEST_CITY_JSON);
  writeJson(join(dir, "glossary.json"), { city: TEST_CITY_KEY, entries: [] });
  for (const m of mappings) {
    const key = m.datasetKey as string;
    writeJson(join(dir, `${key}.mapping.json`), m);
    writeJson(join(dir, "fixtures", `${key}.columns.json`), columns);
    writeJson(join(dir, "fixtures", `${key}.sample.json`), []);
  }
  return root;
}
