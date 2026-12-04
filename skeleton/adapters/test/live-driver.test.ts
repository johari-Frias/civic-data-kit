/**
 * Unit tests for the live driver (design.md, "Live driver"; task 12.3) with the New York fixtures through the fake
 * `fetch`. The two Lease Check datasets, `housing-violations` and `housing-complaints`, join on `hpd-building`.
 *
 * The responses come from the recordings in `test/fixtures/socrata/` and from the saved New York fixtures in
 * `cities/nyc/fixtures/`: the column lists, the sample rows (reduced to the requested columns), and `rowsUpdatedAt`
 * as read on 2026-11-24 (V11). Where a test needs a response that no fixture holds, it is built from those rows and
 * marked "test data": the Socrata row identifiers, the rows of an `addr:` place and the rows of a read that takes two
 * pages. The driver asks for no row count (Bugfix `live-driver-row-count`), so no count is served. Nothing uses the network.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CivicRecordSchema,
  normaliseBatch,
  PlaceSchema,
  requestedColumns,
  SummarySchema,
  type Column,
  type Mapping,
  type RawRow,
  type SocrataSource,
} from "@civic-data-kit/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INTERACTIVE_RETRY } from "../src/http";
import { createLiveDriver, parseLiveCity, type LiveCity, type LiveDriverOptions } from "../src/live-driver";
import { loadLiveCity } from "../src/node";
import { placeColumns, searchQueryFor } from "../src/queries";
import { allowedColumns } from "../src/rows";
import { buildSearchPlan, columnTypes } from "../src/search";
import { buildSnapshot, memorySnapshotStore, serialiseSnapshot, snapshotFileName, type SnapshotFile, type SnapshotStore } from "../src/snapshot";
import { renderSoqlEquals, renderSoqlPlan } from "../src/socrata";
import type { AdapterContext, Equals } from "../src/types";
import { fakeFetch, type Fixture } from "./fake-fetch";
import { entry, mappingAt, REPO_ROOT } from "./recorded";

const NOW = new Date("2026-11-24T06:00:00.000Z");
const VIOLATIONS_PATH = "cities/nyc/housing-violations.mapping.json";
const COMPLAINTS_PATH = "cities/nyc/housing-complaints.mapping.json";
const violations = mappingAt(VIOLATIONS_PATH);
const complaints = mappingAt(COMPLAINTS_PATH);
const loaded = loadLiveCity(REPO_ROOT, "nyc");
if (!loaded.ok) throw new Error(`cities/nyc does not load: ${JSON.stringify(loaded.problems)}`);
const NYC: LiveCity = loaded.value;
const TIMEZONE = NYC.city.timezone;
const BUILDING = "9176";
const PLACE = `nyc:hpd-building:${BUILDING}`;
const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };

/** `rowsUpdatedAt` of each dataset, read on 2026-11-24 (V11). */
const ROWS_UPDATED_AT: Record<string, number> = { "wvxf-dwi5": 1795449861, "ygpa-z7cr": 1795446531 };

const json = (path: string): unknown => JSON.parse(readFileSync(join(REPO_ROOT, ...path.split("/")), "utf8"));
const sample = (key: string): RawRow[] => json(`cities/nyc/fixtures/${key}.sample.json`) as RawRow[];
const savedColumns = (key: string): Column[] => json(`cities/nyc/fixtures/${key}.columns.json`) as Column[];
const pathOf = (m: Mapping): string => (m.datasetKey === "housing-violations" ? VIOLATIONS_PATH : COMPLAINTS_PATH);
const sourceOf = (m: Mapping): SocrataSource => m.source as SocrataSource;
const base = (m: Mapping): string => `https://${sourceOf(m).domain}`;

/** A sample row reduced to the mapping's requested columns, as a portal answers a read that names them. */
function project(m: Mapping, row: RawRow): RawRow {
  const out: RawRow = {};
  for (const c of allowedColumns(requestedColumns(m), m.blockedFields)) if (Object.hasOwn(row, c)) out[c] = row[c];
  return out;
}

const idField = (m: Mapping): string => m.place.idField;
const buildingRows = (m: Mapping, building = BUILDING): RawRow[] => sample(m.datasetKey).filter((r) => r[idField(m)] === building).map((r) => project(m, r));

function fixture(m: Mapping, url: string, body: unknown, headers: Fixture["response"]["headers"] = { "content-type": "application/json;charset=utf-8" }, status = 200): Fixture {
  return { recordedAt: NOW.toISOString(), mapping: pathOf(m), request: { method: "GET", url }, response: { status, headers, body } };
}

const columnsFixture = (m: Mapping, columns: Column[] = savedColumns(m.datasetKey)): Fixture => fixture(m, `${base(m)}/api/views/${sourceOf(m).id}/columns.json`, columns);
const viewFixture = (m: Mapping): Fixture => fixture(m, `${base(m)}/api/views/${sourceOf(m).id}.json`, { rowsUpdatedAt: ROWS_UPDATED_AT[sourceOf(m).id] });

function rowsUrl(m: Mapping, where: readonly Equals[], offset = 0, limit = 1_000): string {
  const params: Record<string, string> = { $select: [...allowedColumns(requestedColumns(m), m.blockedFields), ":id"].join(",") };
  if (where.length > 0) params.$where = renderSoqlEquals(where);
  Object.assign(params, { $order: ":id", $limit: String(limit), $offset: String(offset) });
  return `${base(m)}/resource/${sourceOf(m).id}.json?${new URLSearchParams(params)}`;
}

/** Test data: each row gets a Socrata row identifier. */
const withIds = (rows: readonly RawRow[], prefix: string): RawRow[] => rows.map((r, i) => ({ ...r, ":id": `row-${prefix}-${String(i).padStart(5, "0")}` }));

function rowsFixture(m: Mapping, where: readonly Equals[], rows: readonly RawRow[], options: { offset?: number; lastModified?: string } = {}): Fixture {
  const headers: Fixture["response"]["headers"] = { "content-type": "application/json;charset=utf-8", "last-modified": options.lastModified ?? "Mon, 23 Nov 2026 16:02:51 GMT" };
  return fixture(m, rowsUrl(m, where, options.offset ?? 0), withIds(rows, `${m.datasetKey}-${options.offset ?? 0}`), headers);
}

const byBuilding = (m: Mapping, building = BUILDING): Equals[] => [{ column: idField(m), value: building }];

/** Everything one dataset's live read of the building needs. */
const liveRead = (m: Mapping, rows = buildingRows(m)): Fixture[] => [columnsFixture(m), viewFixture(m), rowsFixture(m, byBuilding(m), rows)];

/** The records and place `normaliseBatch` gives for rows, as the driver should report them. */
function expected(m: Mapping, rows: RawRow[], loadedAt: string, placeId = PLACE) {
  const result = normaliseBatch({ mapping: m, timezone: TIMEZONE, rows, loadedAt, now: NOW });
  return { records: result.records.filter((r) => r.placeId === placeId), place: result.places.find((p) => p.placeId === placeId), rejects: result.rejects };
}

/** A snapshot file of a mapping's rows, as the app build bundles it. */
function snapshotFile(m: Mapping, rows: RawRow[], scope: { kind: "all" } | { kind: "places"; placeIds: string[] }, takenAt = "2026-11-20T06:00:00.000Z"): SnapshotFile & { city: string } {
  const built = buildSnapshot({ mapping: m, columns: savedColumns(m.datasetKey), takenAt, sourceUpdatedAt: new Date((ROWS_UPDATED_AT[sourceOf(m).id] as number) * 1_000).toISOString(), scope, rows });
  if (!built.ok) throw new Error(JSON.stringify(built.problems));
  return { city: "nyc", name: snapshotFileName(m.datasetKey, takenAt), json: JSON.parse(serialiseSnapshot(built.value)) as unknown };
}

/** A store that counts its reads. */
function countingStore(files: Array<SnapshotFile & { city: string }>): SnapshotStore & { lists: number } {
  const inner = memorySnapshotStore(files);
  const store = {
    lists: 0,
    async list(city: string, datasetKey: string) {
      store.lists += 1;
      return inner.list(city, datasetKey);
    },
  };
  return store;
}

/** A portal that does not respond: every request fails as a network error. */
function downFetch(): { fetch: typeof fetch; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetch: (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      throw new TypeError("fake: the portal does not respond");
    }) as typeof fetch,
  };
}

function driver(fetch: typeof globalThis.fetch, options: Partial<LiveDriverOptions> = {}) {
  return createLiveDriver({ cities: [NYC], snapshots: memorySnapshotStore([]), now: () => NOW, ...options, adapters: { ...quiet, fetch, ...(options.adapters ?? {}) } });
}

const read = { city: "nyc", app: "lease-check", placeId: PLACE } as const;

/** Test data: the building's complaint rows without a building ID, so that their place uses the addr: form. */
const addrRows = (): RawRow[] => buildingRows(complaints).map(({ building_id: _id, bin: _bin, bbl: _bbl, ...rest }) => rest);
const ADDR_MATCH: Equals[] = [
  { column: "house_number", value: "413" },
  { column: "street_name", value: "CENTRAL PARK WEST" },
  { column: "borough", value: "MANHATTAN" },
  { column: "post_code", value: "10025" },
];

async function report(d: ReturnType<typeof driver>, input: Parameters<ReturnType<typeof driver>["readPlace"]>[0] = read) {
  const result = await d.readPlace(input);
  if (!result.ok) throw new Error(`readPlace failed: ${JSON.stringify(result.problems)}`);
  return result.value;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("readPlace", () => {
  it("joins housing violations and complaints on hpd-building and reports every dataset as read live", async () => {
    const fake = fakeFetch([...liveRead(violations), ...liveRead(complaints)]);
    const r = await report(driver(fake.fetch));
    const loadedAt = NOW.toISOString();
    const c = expected(complaints, buildingRows(complaints), loadedAt);
    const v = expected(violations, buildingRows(violations), loadedAt);
    expect(c.records.length).toBeGreaterThan(0);
    expect(v.records.length).toBeGreaterThan(0);
    expect(r.records).toEqual([...c.records, ...v.records]);
    expect(r.datasets).toEqual([
      { datasetKey: "housing-complaints", read: "live", covered: true, loadedAt, stale: false, sourceUpdatedAt: "2026-11-23T15:08:51.000Z", problems: [] },
      { datasetKey: "housing-violations", read: "live", covered: true, loadedAt, stale: false, sourceUpdatedAt: "2026-11-23T16:04:21.000Z", problems: [] },
    ]);
    expect(r.complete).toBe(true);
    expect(r.stale).toBe(false);
    // The place merges both datasets' places: each field from the first that has it.
    expect(r.place).toEqual({ ...v.place, ...c.place, officialIds: { ...v.place?.officialIds, ...c.place?.officialIds } });
    expect(r.place?.officialIds).toEqual({ "hpd-building": BUILDING, bin: "1055309", bbl: "1018370029" });
    expect(PlaceSchema.safeParse(r.place).success).toBe(true);
    for (const record of r.records) expect(CivicRecordSchema.safeParse(record).success).toBe(true);
    expect(SummarySchema.safeParse(r.summary).success).toBe(true);
    expect(r.summary).toMatchObject({ placeId: PLACE, total: r.records.length, dataLoadedAt: loadedAt, stale: false });
    expect(r.questions.every((q) => q.recordIds.every((id) => r.records.some((rec) => rec.id === id)))).toBe(true);
    expect(r.rejects).toEqual([...c.rejects.map((j) => ({ ...j, datasetKey: "housing-complaints" })), ...v.rejects.map((j) => ({ ...j, datasetKey: "housing-violations" }))]);
    expect(fake.failures).toEqual([]);
  });

  it("serves each dataset's snapshot, with its takenAt, when the portal is down, and reads snapshots through the memory store with no request for them", async () => {
    const globalFetch = vi.fn();
    vi.stubGlobal("fetch", globalFetch);
    const log = vi.spyOn(console, "log");
    const error = vi.spyOn(console, "error");
    const warn = vi.spyOn(console, "warn");
    const takenAt = "2026-11-20T06:00:00.000Z";
    const store = countingStore([
      snapshotFile(violations, buildingRows(violations), { kind: "places", placeIds: [PLACE] }, takenAt),
      snapshotFile(complaints, buildingRows(complaints), { kind: "places", placeIds: [PLACE] }, takenAt),
    ]);
    const down = downFetch();
    const r = await report(driver(down.fetch, { snapshots: store }));
    const c = expected(complaints, buildingRows(complaints), takenAt);
    const v = expected(violations, buildingRows(violations), takenAt);
    expect(r.records).toEqual([...c.records, ...v.records]);
    expect(r.records.every((rec) => rec.loadedAt === takenAt)).toBe(true);
    for (const state of r.datasets) {
      expect(state).toMatchObject({ read: "snapshot", covered: true, snapshotTakenAt: takenAt, loadedAt: takenAt, stale: false });
      expect(state.problems.map((p) => p.code)).toEqual(["unreachable"]);
      expect(state.problems[0]?.message).toMatch(/^socrata https:\/\/data\.cityofnewyork\.us\/api\/views\/[a-z0-9-]+\/columns\.json: unreachable, after 2 attempts$/);
    }
    expect(r.complete).toBe(true);
    expect(r.summary?.dataLoadedAt).toBe(takenAt);
    // The only requests went to the portal: the store read the bundled files.
    expect(down.urls.every((u) => u.startsWith("https://data.cityofnewyork.us/api/views/"))).toBe(true);
    expect(down.urls).toHaveLength(4);
    expect(store.lists).toBe(2);
    expect(globalFetch).not.toHaveBeenCalled();
    // The driver writes no logs (requirement 4.5).
    expect([log, error, warn].every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it("serves the snapshot when the portal times out", async () => {
    const hanging = (async (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof fetch;
    const store = memorySnapshotStore([snapshotFile(violations, buildingRows(violations), { kind: "all" }), snapshotFile(complaints, buildingRows(complaints), { kind: "all" })]);
    const r = await report(driver(hanging, { snapshots: store, adapters: { retry: { ...INTERACTIVE_RETRY, timeoutMs: 20 } } }));
    expect(r.datasets.map((s) => [s.read, s.covered, s.problems.map((p) => p.code)])).toEqual([
      ["snapshot", true, ["timeout"]],
      ["snapshot", true, ["timeout"]],
    ]);
  });

  it("does not read a dataset whose live column list lacks a requested column, reports schema-drift with every missing column, and uses its snapshot", async () => {
    const drifted = savedColumns("housing-complaints").filter((c) => c.fieldName !== "post_code" && c.fieldName !== "type");
    const fake = fakeFetch([...liveRead(violations), columnsFixture(complaints, drifted)]);
    const store = memorySnapshotStore([snapshotFile(complaints, buildingRows(complaints), { kind: "places", placeIds: [PLACE] })]);
    const r = await report(driver(fake.fetch, { snapshots: store }));
    const state = r.datasets[0];
    expect(state).toMatchObject({ datasetKey: "housing-complaints", read: "snapshot", covered: true, snapshotTakenAt: "2026-11-20T06:00:00.000Z" });
    expect(state?.problems).toEqual([
      { code: "schema-drift", message: 'housing-complaints: the dataset\'s live column list lacks the requested columns "post_code", "type"', columns: ["post_code", "type"] },
    ]);
    expect(fake.requests.filter((q) => q.url.includes("ygpa-z7cr")).map((q) => new URL(q.url).pathname)).toEqual(["/api/views/ygpa-z7cr/columns.json"]);
    expect(r.datasets[1]).toMatchObject({ read: "live", covered: true });
    expect(r.complete).toBe(true);
  });

  it("reports a place outside the snapshot's scope as not covered, never as having no records, and the report as incomplete", async () => {
    const other = `nyc:hpd-building:31602`;
    const store = memorySnapshotStore([
      snapshotFile(violations, buildingRows(violations, "31602"), { kind: "places", placeIds: [other] }),
      snapshotFile(complaints, buildingRows(complaints, "31602"), { kind: "places", placeIds: [other] }),
    ]);
    const r = await report(driver(downFetch().fetch, { snapshots: store }));
    for (const state of r.datasets) {
      expect(state).toMatchObject({ read: "snapshot", covered: false, snapshotTakenAt: "2026-11-20T06:00:00.000Z" });
      expect(state.problems.map((p) => p.code)).toEqual(["unreachable", "not-in-snapshot"]);
      expect(state.problems[1]?.message).toBe(`${state.datasetKey}: snapshot ${state.datasetKey}.2026-11-20.json does not include this place, so the dataset does not cover it`);
    }
    expect(r).toMatchObject({ records: [], rejects: [], questions: [], complete: false, stale: false });
    expect(r.summary).toBeUndefined();
    expect(r.place).toBeUndefined();
  });

  it("reports a dataset with no usable snapshot as not read, with the portal's problem, no-snapshot and every refused file", async () => {
    const broken = { city: "nyc", name: "housing-violations.2026-11-21.json", json: { snapshotVersion: 1 } };
    const r = await report(driver(downFetch().fetch, { snapshots: memorySnapshotStore([broken]) }));
    expect(r.datasets.map((s) => [s.datasetKey, s.read, s.covered, s.stale, s.snapshotTakenAt, s.problems.map((p) => p.code)])).toEqual([
      ["housing-complaints", "none", false, false, undefined, ["unreachable", "no-snapshot"]],
      ["housing-violations", "none", false, false, undefined, ["unreachable", "no-snapshot", "snapshot-invalid"]],
    ]);
    expect(r.datasets[1]?.problems[2]?.message).toMatch(/^snapshot housing-violations\.2026-11-21\.json does not pass the snapshot schema at /);
    expect(r).toMatchObject({ records: [], complete: false, stale: false });
    expect(r.summary).toBeUndefined();
  });

  it("marks a dataset older than its threshold as stale, and the report and its summary with it", async () => {
    const later = new Date("2026-12-05T06:00:00.000Z");
    const fake = fakeFetch([...liveRead(violations), ...liveRead(complaints)]);
    const r = await report(driver(fake.fetch, { now: () => later }));
    expect(r.datasets.map((s) => [s.read, s.stale])).toEqual([
      ["live", true],
      ["live", true],
    ]);
    expect(r.stale).toBe(true);
    expect(r.summary?.stale).toBe(true);

    const fresh = createLiveDriver({ cities: [NYC], snapshots: memorySnapshotStore([]), now: () => new Date("2026-11-26T06:00:00.000Z"), adapters: { ...quiet, fetch: fakeFetch([...liveRead(violations), ...liveRead(complaints)]).fetch } });
    expect((await report(fresh)).stale).toBe(false);

    const old = memorySnapshotStore([snapshotFile(violations, buildingRows(violations), { kind: "all" }), snapshotFile(complaints, buildingRows(complaints), { kind: "all" })]);
    const fromSnapshot = await report(driver(downFetch().fetch, { snapshots: old, now: () => later }));
    expect(fromSnapshot.datasets.map((s) => [s.read, s.stale])).toEqual([
      ["snapshot", true],
      ["snapshot", true],
    ]);
    expect(fromSnapshot.stale).toBe(true);
  });

  /** Test data: 1 000 rows of the building on the first page and the sample's rows on the second, with new violation IDs. */
  const twoPages = (): RawRow[][] => {
    const rows = buildingRows(violations);
    const first = Array.from({ length: 1_000 }, (_, i) => ({ ...(rows[i % rows.length] as RawRow), violationid: String(90_000_000 + i) }));
    return [first, rows];
  };

  it("repeats a read that stops with data-changed, and reports it as read live when the repeat succeeds", async () => {
    const [first, second] = twoPages() as [RawRow[], RawRow[]];
    const where = byBuilding(violations);
    const fake = fakeFetch([
      columnsFixture(violations),
      viewFixture(violations),
      rowsFixture(violations, where, first),
      rowsFixture(violations, where, second, { offset: 1_000, lastModified: "Tue, 24 Nov 2026 05:00:00 GMT" }),
      rowsFixture(violations, where, first),
      rowsFixture(violations, where, second, { offset: 1_000 }),
      ...liveRead(complaints),
    ]);
    const r = await report(driver(fake.fetch));
    expect(r.datasets[1]).toMatchObject({ datasetKey: "housing-violations", read: "live", covered: true, problems: [] });
    expect(r.records.filter((rec) => rec.datasetKey === "housing-violations")).toEqual(expected(violations, [...first, ...second], NOW.toISOString()).records);
    const pages = fake.requests.filter((q) => q.url.includes("/resource/wvxf-dwi5.json?") && q.url.includes("24order")).map((q) => new URL(q.url).searchParams.get("$offset"));
    expect(pages).toEqual(["0", "1000", "0", "1000"]);
  });

  it("uses the snapshot after a third read that stops with data-changed", async () => {
    const [first, second] = twoPages() as [RawRow[], RawRow[]];
    const where = byBuilding(violations);
    const fake = fakeFetch([
      columnsFixture(violations),
      viewFixture(violations),
      rowsFixture(violations, where, first),
      rowsFixture(violations, where, second, { offset: 1_000, lastModified: "Tue, 24 Nov 2026 05:00:00 GMT" }),
      ...liveRead(complaints),
    ]);
    const store = memorySnapshotStore([snapshotFile(violations, buildingRows(violations), { kind: "places", placeIds: [PLACE] })]);
    const r = await report(driver(fake.fetch, { snapshots: store }));
    expect(r.datasets[1]).toMatchObject({ read: "snapshot", covered: true });
    expect(r.datasets[1]?.problems.map((p) => p.code)).toEqual(["data-changed"]);
    const pages = fake.requests.filter((q) => q.url.includes("/resource/wvxf-dwi5.json?") && q.url.includes("24order")).map((q) => new URL(q.url).searchParams.get("$offset"));
    expect(pages).toEqual(["0", "1000", "0", "1000", "0", "1000"]);
  });

  it("reports a dataset whose places use another scheme as not-joined, and makes no request to it", async () => {
    const variant = parseLiveCity(NYC.city, [{ ...json(VIOLATIONS_PATH) as object }, { ...(json(COMPLAINTS_PATH) as Record<string, unknown>), place: { idScheme: "hpd-complaint-building", idField: "building_id" } }]);
    if (!variant.ok) throw new Error(JSON.stringify(variant.problems));
    const fake = fakeFetch(liveRead(violations));
    const r = await report(createLiveDriver({ cities: [variant.value], snapshots: memorySnapshotStore([]), now: () => NOW, adapters: { ...quiet, fetch: fake.fetch } }));
    expect(r.datasets[0]).toEqual({
      datasetKey: "housing-complaints",
      read: "none",
      covered: false,
      stale: false,
      problems: [{ code: "not-joined", message: 'housing-complaints: its places use the scheme "hpd-complaint-building", not "hpd-building", and datasets are never joined through officialIds' }],
    });
    expect(fake.requests.some((q) => q.url.includes("ygpa-z7cr"))).toBe(false);
    expect(r.datasets[1]).toMatchObject({ read: "live", covered: true });
    expect(r.complete).toBe(false);
    expect(r.summary?.total).toBe(r.records.length);
  });


  it("reads an addr: place through its match values, and reports the datasets without match values as not joined", async () => {
    const addrId = normaliseBatch({ mapping: complaints, timezone: TIMEZONE, rows: addrRows(), loadedAt: NOW.toISOString(), now: NOW }).places[0]?.placeId as string;
    expect(addrId).toBe("nyc:addr:413 CENTRAL PARK W MANHATTAN 10025");
    const fake = fakeFetch([columnsFixture(complaints), viewFixture(complaints), rowsFixture(complaints, ADDR_MATCH, addrRows())]);
    const r = await report(driver(fake.fetch), { city: "nyc", app: "lease-check", placeId: addrId, match: { "housing-complaints": ADDR_MATCH } });
    const c = expected(complaints, addrRows(), NOW.toISOString(), addrId);
    expect(c.records.length).toBeGreaterThan(0);
    expect(r.records).toEqual(c.records);
    expect(r.place).toEqual(c.place);
    expect(r.datasets.map((s) => [s.datasetKey, s.read, s.covered, s.problems.map((p) => p.code)])).toEqual([
      ["housing-complaints", "live", true, ["address-spelling"]],
      ["housing-violations", "none", false, ["not-joined"]],
    ]);
    expect(r.complete).toBe(false);
    expect(r.datasets[0]?.problems[0]?.message).toBe("housing-complaints: read by the address spelling of the search hit, so rows that spell the address differently are not included");
    expect(fake.requests.some((q) => q.url.includes("wvxf-dwi5"))).toBe(false);
  });

  it("refuses match values given with a place ID in another form, before any request", async () => {
    const fake = fakeFetch([]);
    const result = await driver(fake.fetch).readPlace({ ...read, match: { "housing-complaints": ADDR_MATCH } });
    expect(result).toEqual({ ok: false, problems: [{ path: "match", message: "is accepted only with a place ID in the addr: form (requirement 9.11)" }] });
    expect(fake.requests).toEqual([]);
  });

  it("reuses each dataset's column list and metadata for 15 minutes, and reads them again after", async () => {
    let clock = NOW.getTime();
    const fake = fakeFetch([...liveRead(violations), ...liveRead(complaints)]);
    const d = createLiveDriver({ cities: [NYC], snapshots: memorySnapshotStore([]), now: () => new Date(clock), adapters: { ...quiet, fetch: fake.fetch } });
    const paths = () => fake.requests.map((q) => new URL(q.url)).map((u) => `${u.pathname}${u.searchParams.get("$select") === "count(*) AS n" ? " count" : u.searchParams.has("$order") ? " rows" : ""}`);
    await report(d);
    expect(paths()).toHaveLength(6);
    clock += 14 * 60_000;
    await report(d);
    expect(paths().slice(6).sort()).toEqual(["/resource/wvxf-dwi5.json rows", "/resource/ygpa-z7cr.json rows"]);
    clock += 2 * 60_000;
    await report(d);
    expect(paths().slice(8)).toHaveLength(6);
  });
});

/** Whether a request is a full-table count: Socrata's `$select=count(*) AS n`. */
const isCount = (url: string): boolean => new URL(url).searchParams.get("$select") === "count(*) AS n";

/**
 * A fetch that never answers a count request: it ends only when its abort signal fires, as New York's portal did on
 * 4 December 2026 for `wvxf-dwi5` and `ygpa-z7cr`. Every other request goes to `inner`.
 */
function countNeverAnswers(inner: typeof fetch): { fetch: typeof fetch; counts: string[] } {
  const counts: string[] = [];
  return {
    counts,
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!isCount(url)) return inner(input, init);
      counts.push(url);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }) as typeof fetch,
  };
}

describe("readPlace and the row count (Bugfix live-driver-row-count)", () => {
  it("reads each dataset's update time without a count request", async () => {
    const fake = fakeFetch([...liveRead(violations), ...liveRead(complaints)]);
    const r = await report(driver(fake.fetch));
    expect(fake.requests.filter((q) => isCount(q.url))).toEqual([]);
    expect(r.datasets.map((s) => [s.datasetKey, s.read, s.sourceUpdatedAt, s.problems])).toEqual([
      ["housing-complaints", "live", "2026-11-23T15:08:51.000Z", []],
      ["housing-violations", "live", "2026-11-23T16:04:21.000Z", []],
    ]);
    expect(fake.requests.map((q) => new URL(q.url).pathname).sort()).toEqual([
      "/api/views/wvxf-dwi5.json",
      "/api/views/wvxf-dwi5/columns.json",
      "/api/views/ygpa-z7cr.json",
      "/api/views/ygpa-z7cr/columns.json",
      "/resource/wvxf-dwi5.json",
      "/resource/ygpa-z7cr.json",
    ]);
  });

  it("keeps the update time, and marks old data stale, when the portal never answers a count", async () => {
    const later = new Date("2026-12-05T06:00:00.000Z");
    const portal = countNeverAnswers(fakeFetch([...liveRead(violations), ...liveRead(complaints)]).fetch);
    const r = await report(driver(portal.fetch, { now: () => later, adapters: { retry: { ...INTERACTIVE_RETRY, timeoutMs: 25 } } }));
    expect(r.datasets.map((s) => [s.datasetKey, s.read, s.sourceUpdatedAt, s.stale, s.problems])).toEqual([
      ["housing-complaints", "live", "2026-11-23T15:08:51.000Z", true, []],
      ["housing-violations", "live", "2026-11-23T16:04:21.000Z", true, []],
    ]);
    expect(portal.counts).toEqual([]);
    expect(r.stale).toBe(true);
    expect(r.summary?.stale).toBe(true);
  });
});

describe("search", () => {
  /** Test data: the building's complaints as hits, and one hit whose row has no building ID. */
  const complaintHits = (): RawRow[] => {
    const columns = allowedColumns(placeColumns(complaints), complaints.blockedFields);
    const pick = (row: RawRow): RawRow => Object.fromEntries(columns.filter((c) => Object.hasOwn(row, c)).map((c) => [c, row[c]]));
    const [first] = buildingRows(complaints) as [RawRow];
    const { building_id: _id, bin: _bin, bbl: _bbl, ...noId } = pick(first);
    return [pick(first), noId];
  };

  function complaintsSearch(text: string, limit: number, hits: RawRow[]): Fixture {
    const query = searchQueryFor(complaints, text, limit);
    const types = columnTypes(savedColumns("housing-complaints"));
    const plan = buildSearchPlan(query, types);
    if (plan === undefined) throw new Error("no plan");
    const list = allowedColumns(query.columns, query.blockedFields).join(",");
    const params = { $select: list, $where: renderSoqlPlan(plan, types), $group: list, $order: list, $limit: String(limit) };
    return fixture(complaints, `${base(complaints)}/resource/ygpa-z7cr.json?${new URLSearchParams(params)}`, hits);
  }

  it("searches both datasets, returns each place once, and gives match values only to addr: hits", async () => {
    const fake = fakeFetch([...entry("socrata", "nyc-violations-search"), columnsFixture(complaints), complaintsSearch("413 CENTRAL PARK", 10, complaintHits())]);
    const result = await driver(fake.fetch).search({ city: "nyc", app: "lease-check", text: "413 CENTRAL PARK", limit: 10 });
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const { hits, datasets } = result.value;
    expect(hits.map((h) => h.place.placeId)).toEqual([PLACE, "nyc:addr:413 CENTRAL PARK W MANHATTAN 10025"]);
    expect(hits[0]?.match).toBeUndefined();
    expect(hits[0]?.place.officialIds).toEqual({ "hpd-building": BUILDING, bin: "1055309", bbl: "1018370029" });
    expect(hits[1]?.match).toEqual({ "housing-complaints": ADDR_MATCH });
    for (const hit of hits) expect(PlaceSchema.safeParse(hit.place).success).toBe(true);
    expect(datasets.map((s) => [s.datasetKey, s.read, s.covered, s.problems])).toEqual([
      ["housing-complaints", "live", true, []],
      ["housing-violations", "live", true, []],
    ]);
    expect(fake.failures).toEqual([]);
  });

  it("gives a hit's match values back to readPlace, which reads the addr: place", async () => {
    const searchFetch = fakeFetch([...entry("socrata", "nyc-violations-search"), columnsFixture(complaints), complaintsSearch("413 CENTRAL PARK", 10, complaintHits())]);
    const found = await driver(searchFetch.fetch).search({ city: "nyc", app: "lease-check", text: "413 CENTRAL PARK", limit: 10 });
    if (!found.ok) throw new Error("search failed");
    const hit = found.value.hits[1];
    if (hit?.match === undefined) throw new Error("no addr: hit");
    const readFetch = fakeFetch([columnsFixture(complaints), viewFixture(complaints), rowsFixture(complaints, ADDR_MATCH, addrRows())]);
    const r = await report(driver(readFetch.fetch), { city: "nyc", app: "lease-check", placeId: hit.place.placeId, match: hit.match });
    expect(r.records.length).toBeGreaterThan(0);
    expect(r.datasets[0]).toMatchObject({ read: "live", covered: true });
    expect(r.datasets[0]?.problems.map((p) => p.code)).toEqual(["address-spelling"]);
    expect(r.complete).toBe(false);
  });

  it("keeps to the limit after merging", async () => {
    const violationsSearch = entry("socrata", "nyc-violations-search")[1] as Fixture;
    const oneHit = { ...violationsSearch, request: { ...violationsSearch.request, url: violationsSearch.request.url.replace("%24limit=10", "%24limit=1") } };
    const both = fakeFetch([columnsFixture(violations), oneHit, columnsFixture(complaints), complaintsSearch("413 CENTRAL PARK", 1, complaintHits())]);
    const result = await driver(both.fetch).search({ city: "nyc", app: "lease-check", text: "413 CENTRAL PARK", limit: 1 });
    expect(result.ok && result.value.hits.map((h) => h.place.placeId)).toEqual([PLACE]);
  });

  it("searches the newest snapshot with the same plan when the portal is down, and a snapshot of listed places does not cover the search", async () => {
    const store = memorySnapshotStore([
      snapshotFile(complaints, sample("housing-complaints").map((r) => project(complaints, r)), { kind: "all" }),
      snapshotFile(violations, buildingRows(violations), { kind: "places", placeIds: [PLACE] }),
    ]);
    const result = await driver(downFetch().fetch, { snapshots: store }).search({ city: "nyc", app: "lease-check", text: "413 central park", limit: 10 });
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.value.hits.map((h) => h.place.placeId)).toEqual([PLACE]);
    expect(result.value.datasets.map((s) => [s.datasetKey, s.read, s.covered, s.snapshotTakenAt, s.problems.map((p) => p.code)])).toEqual([
      ["housing-complaints", "snapshot", true, "2026-11-20T06:00:00.000Z", ["unreachable"]],
      ["housing-violations", "snapshot", false, "2026-11-20T06:00:00.000Z", ["unreachable"]],
    ]);
  });

  it("returns no hits, no dataset states and makes no request for text that cleans to nothing", async () => {
    const fake = fakeFetch([]);
    expect(await driver(fake.fetch).search({ city: "nyc", app: "lease-check", text: " %_ ;#* ", limit: 5 })).toEqual({ ok: true, value: { hits: [], datasets: [] } });
    expect(fake.requests).toEqual([]);
  });
});

describe("input validation (requirement 9.10)", () => {
  it("refuses invalid readPlace input before any request", async () => {
    const leaseOnly = parseLiveCity({ ...NYC.city, apps: ["lease-check"] }, [json(VIOLATIONS_PATH), json(COMPLAINTS_PATH)]);
    if (!leaseOnly.ok) throw new Error("the lease-only city is invalid");
    const fake = fakeFetch([]);
    const d = createLiveDriver({ cities: [leaseOnly.value], snapshots: memorySnapshotStore([]), now: () => NOW, adapters: { ...quiet, fetch: fake.fetch } });
    const addr = "nyc:addr:413 CENTRAL PARK W MANHATTAN 10025";
    const cases: Array<[string, unknown, string]> = [
      ["an unknown city", { ...read, city: "boston", placeId: "boston:sam:1" }, "city"],
      ["a city key that is not a key", { ...read, city: "New York" }, "city"],
      ["an app the city does not list", { ...read, app: "inspection-finder" }, "app"],
      ["an unknown app", { ...read, app: "risk-scores" }, "app"],
      ["a place ID of another city", { ...read, placeId: "boston:hpd-building:9176" }, "placeId"],
      ["a place ID with no scheme", { ...read, placeId: "nyc:9176" }, "placeId"],
      ["a scheme that is not a key", { ...read, placeId: "nyc:HPD:9176" }, "placeId"],
      ["an empty value", { ...read, placeId: "nyc:hpd-building:" }, "placeId"],
      ["a control character", { ...read, placeId: "nyc:hpd-building:91\n76" }, "placeId"],
      ["an identifier above 200 characters", { ...read, placeId: `nyc:hpd-building:${"9".repeat(201)}` }, "placeId"],
      ["a place ID above 300 characters", { ...read, placeId: `nyc:addr:${"A".repeat(300)}` }, "placeId"],
      ["an unknown key", { ...read, extra: true }, ""],
      ["match for a dataset the app does not have", { ...read, placeId: addr, match: { "restaurant-inspections": [{ column: "camis", value: "1" }] } }, "match.restaurant-inspections"],
      ["match on a column that is not requested", { ...read, placeId: addr, match: { "housing-complaints": [{ column: "apartment", value: "3B" }] } }, "match.housing-complaints[0].column"],
      ["match with no condition", { ...read, placeId: addr, match: { "housing-complaints": [] } }, "match.housing-complaints"],
      ["match with 11 conditions", { ...read, placeId: addr, match: { "housing-complaints": Array.from({ length: 11 }, () => ({ column: "borough", value: "MANHATTAN" })) } }, "match.housing-complaints"],
      ["a match value with a control character", { ...read, placeId: addr, match: { "housing-complaints": [{ column: "borough", value: "MAN\u0000" }] } }, "match.housing-complaints[0].value"],
      ["a match value above 200 characters", { ...read, placeId: addr, match: { "housing-complaints": [{ column: "borough", value: "M".repeat(201) }] } }, "match.housing-complaints[0].value"],
      ["a match column that is not a plain identifier", { ...read, placeId: addr, match: { "housing-complaints": [{ column: ":@computed_region_x", value: "1" }] } }, "match.housing-complaints[0].column"],
    ];
    for (const [what, input, path] of cases) {
      const result = await d.readPlace(input as never);
      expect(result.ok, what).toBe(false);
      if (!result.ok) {
        expect(result.problems.map((p) => p.path), what).toContain(path);
        expect(JSON.stringify(result.problems), what).not.toContain("3B");
      }
    }
    expect(fake.requests).toEqual([]);
  });

  it("refuses invalid search input before any request", async () => {
    const fake = fakeFetch([]);
    const d = driver(fake.fetch);
    const search = { city: "nyc", app: "lease-check", text: "413 CENTRAL PARK", limit: 10 };
    const cases: Array<[string, unknown, string]> = [
      ["text above 1 000 characters", { ...search, text: "A".repeat(1_001) }, "text"],
      ["text that is not text", { ...search, text: 413 }, "text"],
      ["a limit of 0", { ...search, limit: 0 }, "limit"],
      ["a limit of 51", { ...search, limit: 51 }, "limit"],
      ["a limit that is not whole", { ...search, limit: 1.5 }, "limit"],
      ["an unknown city", { ...search, city: "boston" }, "city"],
      ["an unknown key", { ...search, near: "me" }, ""],
    ];
    for (const [what, input, path] of cases) {
      const result = await d.search(input as never);
      expect(result.ok, what).toBe(false);
      if (!result.ok) {
        expect(result.problems.map((p) => p.path), what).toContain(path);
        expect(JSON.stringify(result.problems), what).not.toContain("AAAA");
      }
    }
    expect(fake.requests).toEqual([]);
  });

  it("throws for an invalid city or mapping passed directly to the driver, which is a programmer error", () => {
    expect(() => createLiveDriver({ cities: [{ city: NYC.city, mappings: [{ ...violations, blockedFields: ["buildingid"] }] }], snapshots: memorySnapshotStore([]) })).toThrow(/invalid/);
    expect(() => createLiveDriver({ cities: [NYC, NYC], snapshots: memorySnapshotStore([]) })).toThrow(/given twice/);
    expect(() => createLiveDriver({ cities: [{ city: NYC.city, mappings: [violations, violations] }], snapshots: memorySnapshotStore([]) })).toThrow(/given twice/);
  });
});
