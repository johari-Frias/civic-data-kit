import { CivicRecordSchema, normaliseBatch, PlaceSchema, requestedColumns, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { ckanFailure, ckanFilters, ckanTimeAsUtc } from "../src/ckan";
import { PortalError } from "../src/errors";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { buildSearchPlan, columnTypes } from "../src/search";
import type { AdapterContext, Source } from "../src/types";
import { parseCkanSql } from "./dialects";
import { fakeFetch, type Fixture } from "./fake-fetch";
import { fakeCkan, type LogicalTable } from "./fake-portals";
import { collect, entry, jsonAt, mappingAt, rejection, withResponse } from "./recorded";

const MAPPING_PATH = "skeleton/adapters/test/fixtures/mappings/boston-building-violations.mapping.json";
const BOSTON = mappingAt(MAPPING_PATH);
const SAM_ID = "1021";
const ACTION = "https://data.boston.gov/api/3/action";
const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };

const adapterFor = (fixtures: readonly Fixture[], context: AdapterContext = {}) => {
  const replay = fakeFetch(fixtures);
  const adapter = createAdapters({ ...quiet, ...context, fetch: replay.fetch }).for(BOSTON.source);
  return { replay, adapter };
};

const params = (url: string): URLSearchParams => new URL(url).searchParams;
const path = (url: string): string => new URL(url).pathname;
const rowsQuery = (pageSize = 2) => rowQueryFor(BOSTON, [{ column: "sam_id", value: SAM_ID }], pageSize);
const resultOf = (f: Fixture) => (f.response.body as { result: Record<string, unknown> }).result;
const recordsOf = (fixtures: readonly Fixture[]): Array<Record<string, unknown>> =>
  fixtures.filter((f) => path(f.request.url).endsWith("/datastore_search")).flatMap((f) => resultOf(f).records as Array<Record<string, unknown>>);
const withoutIdAndNulls = (row: Record<string, unknown>): RawRow => Object.fromEntries(Object.entries(row).filter(([k, v]) => k !== "_id" && v !== null)) as RawRow;
const savedColumns = () => jsonAt("skeleton/adapters/test/fixtures/mappings/boston-building-violations.columns.json") as Array<{ fieldName: string; name: string; dataTypeName: string }>;

describe("the CKAN adapter, with recordings of data.boston.gov", () => {
  it("lists the columns as saved beside the test mapping, without _id", async () => {
    const fixtures = entry("ckan", "boston-violations-columns");
    const fields = (resultOf(fixtures[0] as Fixture).fields as Array<{ id: string }>).map((f) => f.id);
    expect(fields).toContain("_id");
    const { adapter } = adapterFor(fixtures);
    const columns = await adapter.listColumns(BOSTON.source);
    expect(columns).toEqual(savedColumns());
    expect(columns.map((c) => c.fieldName)).toEqual(fields.filter((f) => f !== "_id" && f !== "_full_text"));
    expect(columns.every((c) => c.dataTypeName === "text")).toBe(true);
  });

  it("records the column list with an entry that blocks exactly the mapping's blocked fields and reads the mapping's source (decision 18)", () => {
    const plan = jsonAt("skeleton/adapters/test/fixtures/plan.json") as { entries: Array<Record<string, unknown>> };
    const columnList = plan.entries.find((e) => e.name === "boston-violations-columns");
    expect(columnList).toMatchObject({ operation: "listColumns", source: BOSTON.source });
    expect(columnList).not.toHaveProperty("mapping");
    expect([...(columnList?.blockedFields as string[])].sort()).toEqual([...BOSTON.blockedFields].sort());
    const [recording] = entry("ckan", "boston-violations-columns") as [Fixture];
    expect(recording).toMatchObject({ blockedFields: columnList?.blockedFields });
    expect(resultOf(recording).records).toEqual([]);
  });

  it("reads one sam_id over three pages of page size 2 and an empty last page, sorted by _id, and removes _id from every row", async () => {
    const fixtures = entry("ckan", "boston-violations-rows");
    const { replay, adapter } = adapterFor(fixtures);
    const pages = await collect(adapter.fetchRows(BOSTON.source, rowsQuery()));
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 0]);
    expect(replay.uses).toEqual([1, 1, 1, 1, 1, 1, 1]);
    // The first page, then the version, the first page again, the rest, and the version once more (design.md, "Paging").
    const steps = replay.requests.map((r) => (path(r.url).endsWith("/resource_show") ? "version" : `rows@${params(r.url).get("offset")}`));
    expect(steps).toEqual(["rows@0", "version", "rows@0", "rows@2", "rows@4", "rows@6", "version"]);
    for (const r of replay.requests.filter((x) => path(x.url).endsWith("/datastore_search"))) {
      const p = params(r.url);
      expect(p.get("fields")).toBe([...requestedColumns(BOSTON), "_id"].join(","));
      expect(JSON.parse(p.get("filters") ?? "null")).toEqual({ sam_id: SAM_ID });
      expect([p.get("sort"), p.get("limit"), p.get("include_total")]).toEqual(["_id", "2", "false"]);
    }
    const rows = pages.flat();
    const first = recordsOf([fixtures[0] as Fixture]);
    const rest = recordsOf(fixtures.slice(2));
    expect(rest.slice(0, 2)).toEqual(first);
    expect(rows).toEqual(rest.map(withoutIdAndNulls));
    const allowed = new Set(requestedColumns(BOSTON));
    for (const row of rows) for (const key of Object.keys(row)) expect(allowed.has(key), key).toBe(true);
    expect(new Set(rest.map((r) => r._id)).size).toBe(6);
  });

  it("normalises the recorded Boston rows into records on one place, reading Boston's date form (decision 20)", async () => {
    const fixtures = entry("ckan", "boston-violations-rows");
    const { adapter } = adapterFor(fixtures);
    const rows = (await collect(adapter.fetchRows(BOSTON.source, rowsQuery()))).flat();
    expect(rows).toHaveLength(6);
    for (const row of rows) expect(String(row.status_dttm)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    const recordedAt = (fixtures[0] as Fixture).recordedAt;
    const result = normaliseBatch({ mapping: BOSTON, timezone: "America/New_York", rows, loadedAt: recordedAt, now: new Date(recordedAt) });
    expect(result.records.length + result.rejects.length).toBe(rows.length);
    expect(result.rejects.filter((r) => r.reason === "invalid-date")).toEqual([]);
    expect(result.records.length).toBeGreaterThan(0);
    rows.forEach((row, i) => {
      const record = result.records.find((r) => r.id.endsWith(`:${String(row.case_no)}|${String(row.code)}`));
      if (record !== undefined) expect(record.eventDate, `row ${i}`).toBe(String(row.status_dttm).slice(0, 10));
    });
    for (const record of result.records) expect(CivicRecordSchema.safeParse(record).success).toBe(true);
    expect(result.places.map((p) => p.placeId)).toEqual([`boston:sam:${SAM_ID}`]);
    for (const place of result.places) expect(PlaceSchema.safeParse(place).success).toBe(true);
  });

  it("reads last_modified from the recorded resource_show response as UTC, and the total as rowCount (decision 8)", async () => {
    const fixtures = entry("ckan", "boston-violations-meta");
    const lastModified = resultOf(fixtures[0] as Fixture).last_modified as string;
    expect(lastModified).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/);
    const { replay, adapter } = adapterFor(fixtures);
    const meta = await adapter.getDatasetMeta(BOSTON.source);
    expect(meta).toEqual({ updatedAt: `${lastModified.slice(0, 23)}Z`, rowCount: resultOf(fixtures[1] as Fixture).total });
    expect(meta.rowCount).toBeGreaterThan(0);
    expect(replay.requests.map((r) => path(r.url)).sort()).toEqual(["/api/3/action/datastore_search", "/api/3/action/resource_show"]);
    const count = replay.requests.find((r) => path(r.url).endsWith("/datastore_search"));
    expect(Object.fromEntries(params(count?.url ?? "").entries())).toEqual({ resource_id: (BOSTON.source as { resourceId: string }).resourceId, limit: "0", fields: "_id" });
  });

  it("leaves rowCount out when total_was_estimated is true, and updatedAt out when last_modified is empty", async () => {
    const [resource, count] = entry("ckan", "boston-violations-meta") as [Fixture, Fixture];
    const estimated = withResponse(count, { body: { success: true, result: { ...resultOf(count), total_was_estimated: true } } });
    expect(Object.keys(await adapterFor([resource, estimated]).adapter.getDatasetMeta(BOSTON.source))).toEqual(["updatedAt"]);
    const empty = withResponse(resource, { body: { success: true, result: { last_modified: null } } });
    expect(await adapterFor([empty, count]).adapter.getDatasetMeta(BOSTON.source)).toEqual({ rowCount: resultOf(count).total });
  });

  it("reads only resource_show with rowCount false, and gives no rowCount (C48)", async () => {
    const [resource] = entry("ckan", "boston-violations-meta") as [Fixture, Fixture];
    const lastModified = resultOf(resource).last_modified as string;
    const { replay, adapter } = adapterFor([resource]);
    expect(await adapter.getDatasetMeta(BOSTON.source, { rowCount: false })).toEqual({ updatedAt: `${lastModified.slice(0, 23)}Z` });
    expect(replay.requests.map((r) => path(r.url))).toEqual(["/api/3/action/resource_show"]);
  });

  it("keeps the update time and leaves rowCount out when the count fails, and rejects with resource_show's problem when it fails (C48)", async () => {
    const [resource, count] = entry("ckan", "boston-violations-meta") as [Fixture, Fixture];
    const lastModified = resultOf(resource).last_modified as string;
    const failed = adapterFor([resource, withResponse(count, { status: 500, body: {} })]);
    expect(await failed.adapter.getDatasetMeta(BOSTON.source)).toEqual({ updatedAt: `${lastModified.slice(0, 23)}Z` });
    expect(failed.replay.requests.filter((r) => path(r.url).endsWith("/datastore_search"))).toHaveLength(2);
    const notFound = { status: 404, body: { success: false, error: { __type: "Not Found Error", message: "Not found" } } };
    const down = adapterFor([withResponse(resource, notFound), count]);
    expect(await rejection(down.adapter.getDatasetMeta(BOSTON.source))).toMatchObject({ code: "not-found", status: 404, endpoint: "https://data.boston.gov/api/3/action/resource_show" });
    expect(await rejection(down.adapter.getDatasetMeta(BOSTON.source, { rowCount: false }))).toMatchObject({ code: "not-found", status: 404 });
  });

  it("searches a house number and street with datastore_search_sql on the place columns, and parses back to the plan", async () => {
    const fixtures = entry("ckan", "boston-violations-search");
    const { replay, adapter } = adapterFor(fixtures);
    const query = searchQueryFor(BOSTON, "99 Adams", 5);
    const hits = await adapter.searchAddresses(BOSTON.source, query);
    expect(hits).toEqual((resultOf(fixtures[1] as Fixture).records as Array<Record<string, unknown>>).map(withoutIdAndNulls));
    expect(hits.map((h) => h.sam_id)).toContain(SAM_ID);
    expect(replay.requests.map((r) => path(r.url))).toEqual(["/api/3/action/datastore_search", "/api/3/action/datastore_search_sql"]);
    const p = params(replay.requests[1]?.url ?? "");
    expect([...p.keys()]).toEqual(["sql"]);
    const types = columnTypes(savedColumns());
    const parsed = parseCkanSql(p.get("sql") ?? "", types);
    const columns = placeColumns(BOSTON);
    expect(parsed).toEqual({ ok: true, value: { columns, resourceId: "800a2663-1d6a-46e7-9356-bedb70f5332c", plan: buildSearchPlan(query, types), orderBy: columns, limit: 5 } });
    expect(p.get("sql")).toContain(`WHERE (upper("violation_stno") = '99' AND upper("violation_street") LIKE 'ADAMS%')`);
    for (const hit of hits) for (const key of Object.keys(hit)) expect(columns).toContain(key);
  });

  it("reports HTTP 409 with an invalid value as schema-drift naming the field (V31)", async () => {
    const { adapter } = adapterFor(entry("ckan", "boston-violations-drift"));
    const error = await rejection(collect(adapter.fetchRows(BOSTON.source, { ...rowsQuery(), columns: ["sam_id", "no_such_field"] })));
    expect(error).toBeInstanceOf(PortalError);
    expect(error).toMatchObject({ code: "schema-drift", status: 409, portalCode: "Validation Error", columns: ["no_such_field"], endpoint: `${ACTION}/datastore_search`, attempts: 1 });
    expect((error as PortalError).message).toBe(`ckan ${ACTION}/datastore_search: schema-drift (HTTP 409, Validation Error), column "no_such_field"`);
  });

  it("reports HTTP 404 with a Not Found Error as not-found (V31)", async () => {
    const source = { ...BOSTON.source, resourceId: "00000000-0000-0000-0000-000000000000" } as Source;
    const { adapter } = adapterFor(entry("ckan", "boston-violations-missing"));
    const error = await rejection(collect(adapter.fetchRows(source, rowsQuery())));
    expect(error).toMatchObject({ code: "not-found", status: 404, portalCode: "Not Found Error", endpoint: `${ACTION}/datastore_search` });
    expect((error as PortalError).message).not.toContain("00000000-0000");
  });

  it("reports HTTP 403 as rejected-query, built from the documented error object of the CKAN API guide and from a body without an error object", async () => {
    const [drift] = entry("ckan", "boston-violations-drift") as [Fixture];
    const query = { ...rowsQuery(), columns: ["sam_id", "no_such_field"] };
    const authorization = withResponse(drift, { status: 403, body: { help: "", success: false, error: { message: "Access denied", __type: "Authorization Error" } } });
    expect(await rejection(collect(adapterFor([authorization]).adapter.fetchRows(BOSTON.source, query)))).toMatchObject({ code: "rejected-query", status: 403, portalCode: "Authorization Error", attempts: 1 });
    const page = withResponse(drift, { status: 403, body: "Forbidden" });
    const error = await rejection(collect(adapterFor([page]).adapter.fetchRows(BOSTON.source, query)));
    expect(error).toMatchObject({ code: "rejected-query", status: 403 });
    expect((error as PortalError).portalCode).toBeUndefined();
  });

  it("never sends q or full_text, whatever the operation (C19)", async () => {
    const all = ["columns", "meta", "rows", "search"].flatMap((name) => entry("ckan", `boston-violations-${name}`));
    const { replay, adapter } = adapterFor(all);
    await adapter.listColumns(BOSTON.source);
    await adapter.getDatasetMeta(BOSTON.source);
    await collect(adapter.fetchRows(BOSTON.source, rowsQuery()));
    await adapter.searchAddresses(BOSTON.source, searchQueryFor(BOSTON, "99 Adams", 5));
    expect(replay.requests.length).toBe(11);
    const allowed: Record<string, string[]> = {
      datastore_search: ["resource_id", "limit", "fields", "filters", "sort", "offset", "include_total"],
      datastore_search_sql: ["sql"],
      resource_show: ["id"],
    };
    for (const r of replay.requests) {
      const names = [...params(r.url).keys()];
      expect(names).not.toContain("q");
      expect(names).not.toContain("full_text");
      for (const name of names) expect(allowed[path(r.url).split("/").pop() as string], `${path(r.url)} ${name}`).toContain(name);
      expect(r.token).toBeUndefined();
    }
  });
});

describe("the CKAN adapter's paging checks, with changed recordings", () => {
  it("stops with data-changed when last_modified changes during the read", async () => {
    const fixtures = entry("ckan", "boston-violations-rows");
    const changed = fixtures.map((f, i) => (i === 6 ? withResponse(f, { body: { success: true, result: { last_modified: "2026-11-27T16:38:41.541557" } } }) : f));
    const { adapter } = adapterFor(changed);
    expect(await rejection(collect(adapter.fetchRows(BOSTON.source, rowsQuery())))).toMatchObject({ code: "data-changed", portal: "ckan" });
  });

  it("stops with paging-inconsistent when a page repeats an _id already read", async () => {
    const fixtures = entry("ckan", "boston-violations-rows");
    const repeated = recordsOf([fixtures[2] as Fixture])[0];
    const changed = fixtures.map((f, i) => {
      if (i !== 3) return f;
      const result = resultOf(f);
      return withResponse(f, { body: { success: true, result: { ...result, records: [(result.records as unknown[])[0], repeated] } } });
    });
    expect(await rejection(collect(adapterFor(changed).adapter.fetchRows(BOSTON.source, rowsQuery())))).toMatchObject({ code: "paging-inconsistent" });
  });

  it("follows a response limit lower than asked, as CKAN reports the limit it applied (V20, V30), with the fake CKAN portal", async () => {
    const table: LogicalTable = {
      timezone: "America/New_York",
      columns: [
        { name: "rec_id", kind: "text" },
        { name: "place_id", kind: "text" },
      ],
      rows: Array.from({ length: 7 }, (_, i) => ({ rec_id: `R${i + 1}`, place_id: i % 2 === 0 ? "P1" : "P2" })),
    };
    const fake = fakeCkan({ table, rowsMax: 2 });
    const adapter = createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);
    const pages = await collect(adapter.fetchRows(fake.source, { columns: ["place_id", "rec_id"], blockedFields: [], where: [], pageSize: 5 }));
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 1]);
    expect(pages.flat().map((r) => r.rec_id)).toEqual(["R1", "R2", "R3", "R4", "R5", "R6", "R7"]);
    const reads = fake.requests.filter((r) => r.kind === "ckan:rows");
    expect(reads.map((r) => [r.url.searchParams.get("limit"), r.url.searchParams.get("offset")])).toEqual([
      ["5", "0"],
      ["5", "0"],
      ["5", "2"],
      ["5", "4"],
      ["5", "6"],
    ]);
  });

  it("caps the page size at 32 000 (V20)", async () => {
    // No recording asks for 32 000 rows, so the fake fetch refuses the request; only the request itself is checked.
    const replay = fakeFetch([], { failTest: false });
    const adapter = createAdapters({ ...quiet, fetch: replay.fetch }).for(BOSTON.source);
    await rejection(collect(adapter.fetchRows(BOSTON.source, rowsQuery(50_000))));
    expect(params(replay.requests[0]?.url ?? "").get("limit")).toBe("32000");
  });
});

describe("the CKAN adapter's other rules", () => {
  it("keeps the column list for 15 minutes, then reads it again", async () => {
    let now = Date.parse("2026-11-26T20:00:00.000Z");
    const { replay, adapter } = adapterFor(entry("ckan", "boston-violations-columns"), { now: () => new Date(now) });
    await adapter.listColumns(BOSTON.source);
    now += 899_999;
    await adapter.listColumns(BOSTON.source);
    expect(replay.requests).toHaveLength(1);
    now += 1;
    await adapter.listColumns(BOSTON.source);
    expect(replay.requests).toHaveLength(2);
  });

  it("sends equal conditions once, and makes no request for conditions on one column that cannot all hold", async () => {
    const { replay, adapter } = adapterFor(entry("ckan", "boston-violations-rows"));
    const twice = rowQueryFor(BOSTON, [{ column: "sam_id", value: SAM_ID }, { column: "sam_id", value: SAM_ID }], 2);
    expect((await collect(adapter.fetchRows(BOSTON.source, twice))).flat()).toHaveLength(6);
    const before = replay.requests.length;
    const never = rowQueryFor(BOSTON, [{ column: "sam_id", value: SAM_ID }, { column: "sam_id", value: "1022" }], 2);
    expect(await collect(adapter.fetchRows(BOSTON.source, never))).toEqual([]);
    expect(replay.requests).toHaveLength(before);
  });

  it("refuses a query that names a blocked field, and a source block of another form, before any request", async () => {
    const { replay, adapter } = adapterFor([]);
    const blocked = await rejection(collect(adapter.fetchRows(BOSTON.source, { ...rowsQuery(), columns: ["sam_id", "contact_addr1"] })));
    expect(blocked).toMatchObject({ code: "invalid-query", columns: ["contact_addr1"], attempts: 0 });
    const search = await rejection(adapter.searchAddresses(BOSTON.source, { ...searchQueryFor(BOSTON, "99 Adams", 5), address: "Description" }));
    expect(search).toMatchObject({ code: "invalid-query", columns: ["Description"] });
    const socrata: Source = { portal: "socrata", domain: "data.cityofnewyork.us", id: "43nn-pn8j", landingUrl: "https://data.cityofnewyork.us/d/43nn-pn8j" };
    expect(await rejection(adapter.listColumns(socrata))).toMatchObject({ code: "invalid-query", portal: "ckan" });
    expect(replay.requests).toEqual([]);
  });

  it("makes no request for search text that cleans to nothing", async () => {
    const { replay, adapter } = adapterFor([]);
    expect(await adapter.searchAddresses(BOSTON.source, searchQueryFor(BOSTON, " %_% ", 5))).toEqual([]);
    expect(replay.requests).toEqual([]);
  });

  it("reports a search column missing from the column list as schema-drift before the SQL request", async () => {
    const [columns] = entry("ckan", "boston-violations-columns") as [Fixture];
    const result = resultOf(columns);
    const fields = (result.fields as Array<{ id: string }>).filter((f) => f.id !== "violation_street");
    const { replay, adapter } = adapterFor([withResponse(columns, { body: { success: true, result: { ...result, fields } } })]);
    expect(await rejection(adapter.searchAddresses(BOSTON.source, searchQueryFor(BOSTON, "99 Adams", 5)))).toMatchObject({ code: "schema-drift", columns: ["violation_street"], attempts: 0 });
    expect(replay.requests).toHaveLength(1);
  });

  it("retries HTTP 503, built from the design's outcome table, then reads the recorded answer", async () => {
    const [columns] = entry("ckan", "boston-violations-columns") as [Fixture];
    const { replay, adapter } = adapterFor([withResponse(columns, { status: 503, body: {} }), columns]);
    expect(await adapter.listColumns(BOSTON.source)).toEqual(savedColumns());
    expect(replay.requests).toHaveLength(2);
  });

  it("treats a response without success true as malformed", async () => {
    const [columns] = entry("ckan", "boston-violations-columns") as [Fixture];
    const { adapter } = adapterFor([withResponse(columns, { body: { success: false, result: resultOf(columns) } })]);
    expect(await rejection(adapter.listColumns(BOSTON.source))).toMatchObject({ code: "malformed", status: 200 });
  });
});

describe("the CKAN rules", () => {
  it("reads last_modified as UTC only in the form CKAN writes, naming a real time", () => {
    expect(ckanTimeAsUtc("2026-11-22T18:27:09.369247")).toBe("2026-11-22T18:27:09.369Z");
    expect(ckanTimeAsUtc("2026-11-22T18:27:09")).toBe("2026-11-22T18:27:09.000Z");
    expect(ckanTimeAsUtc("2026-11-22T18:27:09.9")).toBe("2026-11-22T18:27:09.900Z");
    for (const bad of ["", "2026-11-22", "2026-11-22 18:27:09", "2026-11-22T18:27:09Z", "2026-11-22T18:27:09+00:00", "2026-02-30T00:00:00", "2026-11-22T24:00:00"]) {
      expect(ckanTimeAsUtc(bad), bad).toBeUndefined();
    }
  });

  it("writes filters as a JSON object of text values, with no entry for no conditions", () => {
    expect(ckanFilters([])).toBe("");
    expect(JSON.parse(ckanFilters([{ column: "sam_id", value: "1021" }, { column: "status", value: "Open" }]) ?? "")).toEqual({ sam_id: "1021", status: "Open" });
    expect(ckanFilters([{ column: "__proto__", value: "x" }])).toBe('{"__proto__":"x"}');
    expect(ckanFilters([{ column: "a", value: "x" }, { column: "a", value: "y" }])).toBeUndefined();
  });

  it("names a column from a validation error only when the request named it, and never echoes anything else", () => {
    const body = (messages: unknown) => ({ success: false, error: { fields: messages, __type: "Validation Error" } });
    expect(ckanFailure(new Set(["sam_id", "no_such_field"]))({ status: 409, body: body(['invalid value "no_such_field"']) })).toEqual({ code: "schema-drift", columns: ["no_such_field"], portalCode: "Validation Error" });
    expect(ckanFailure(new Set(["sam_id"]))({ status: 409, body: body(['invalid value "Pat_Example"']) })).toEqual({ code: "schema-drift", portalCode: "Validation Error" });
    expect(ckanFailure(new Set(["sam_id"]))({ status: 409, body: body(["Query is not a single statement."]) })).toEqual({ code: "rejected-query", portalCode: "Validation Error" });
    expect(ckanFailure()({ status: 404, body: { success: false, error: { __type: "Not Found Error", message: "Not found" } } })).toEqual({ code: "not-found", portalCode: "Not Found Error" });
    expect(ckanFailure()({ status: 500, body: { success: false, error: { __type: "Internal Server Error" } } })).toEqual({ code: "server-error", portalCode: "Internal Server Error" });
    expect(ckanFailure()({ status: 400, body: undefined })).toBeUndefined();
  });
});
