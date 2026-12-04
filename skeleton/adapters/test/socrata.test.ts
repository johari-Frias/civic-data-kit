import { CivicRecordSchema, normaliseBatch, PlaceSchema, requestedColumns, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { buildSearchPlan, columnTypes } from "../src/search";
import type { AdapterContext, Source } from "../src/types";
import { parseSoqlEquals, parseSoqlPlan } from "./dialects";
import { fakeFetch, type Fixture } from "./fake-fetch";
import { collect, entry, jsonAt, mappingAt, rejection, withResponse } from "./recorded";

const RESTAURANTS = mappingAt("cities/nyc/restaurant-inspections.mapping.json");
const VIOLATIONS = mappingAt("cities/nyc/housing-violations.mapping.json");
const CAMIS = "41460077";
const TOKEN = "test-token-not-real-1234";
const ROWS_ENDPOINT = "https://data.cityofnewyork.us/resource/43nn-pn8j.json";
const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };

const adapterFor = (fixtures: readonly Fixture[], context: AdapterContext = {}, token?: string) => {
  const replay = fakeFetch(fixtures, token === undefined ? {} : { token });
  const adapter = createAdapters({ ...quiet, ...context, fetch: replay.fetch, ...(token === undefined ? {} : { socrataAppToken: token }) }).for(RESTAURANTS.source);
  return { replay, adapter };
};

const params = (url: string): URLSearchParams => new URL(url).searchParams;
const withoutId = (row: Record<string, unknown>): RawRow => Object.fromEntries(Object.entries(row).filter(([k]) => k !== ":id"));
const bodyRows = (fixtures: readonly Fixture[]): Array<Record<string, unknown>> => fixtures.flatMap((f) => f.response.body as Array<Record<string, unknown>>);
const rowsQuery = (pageSize = 2) => rowQueryFor(RESTAURANTS, [{ column: "camis", value: CAMIS }], pageSize);

describe("the Socrata adapter, with recordings of data.cityofnewyork.us", () => {
  it("reads one camis over six pages of page size 2, ordered by :id, and removes :id from every row", async () => {
    const fixtures = entry("socrata", "nyc-restaurants-rows");
    const { replay, adapter } = adapterFor(fixtures);
    const pages = await collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery()));
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 2, 2, 0]);
    expect(replay.uses).toEqual([1, 1, 1, 1, 1, 1]);
    expect(replay.requests.map((r) => params(r.url).get("$offset"))).toEqual(["0", "2", "4", "6", "8", "10"]);
    for (const r of replay.requests) {
      expect(params(r.url).get("$order")).toBe(":id");
      expect(params(r.url).get("$limit")).toBe("2");
      expect(params(r.url).get("$select")).toBe([...requestedColumns(RESTAURANTS), ":id"].join(","));
      expect(parseSoqlEquals(params(r.url).get("$where") ?? "")).toEqual({ ok: true, value: [{ column: "camis", value: CAMIS }] });
    }
    const rows = pages.flat();
    expect(rows).toEqual(bodyRows(fixtures).map(withoutId));
    const allowed = new Set(requestedColumns(RESTAURANTS));
    for (const row of rows) for (const key of Object.keys(row)) expect(allowed.has(key), key).toBe(true);
    expect(rows.every((row) => !Object.hasOwn(row, ":id"))).toBe(true);
  });

  it("gives records and places that pass CivicRecordSchema and PlaceSchema", async () => {
    const fixtures = entry("socrata", "nyc-restaurants-rows");
    const { adapter } = adapterFor(fixtures);
    const rows = (await collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery()))).flat();
    const recordedAt = (fixtures[0] as Fixture).recordedAt;
    const result = normaliseBatch({ mapping: RESTAURANTS, timezone: "America/New_York", rows, loadedAt: recordedAt, now: new Date(recordedAt) });
    expect(result.records.length + result.rejects.length).toBe(rows.length);
    expect(result.records.length).toBeGreaterThan(0);
    for (const record of result.records) expect(CivicRecordSchema.safeParse(record).success, record.id).toBe(true);
    expect(result.places.map((p) => p.placeId)).toEqual([`nyc:camis:${CAMIS}`]);
    for (const place of result.places) expect(PlaceSchema.safeParse(place).success).toBe(true);

    const violations = entry("socrata", "nyc-violations-rows");
    const v = adapterFor(violations).adapter;
    const vRows = (await collect(v.fetchRows(VIOLATIONS.source, rowQueryFor(VIOLATIONS, [{ column: "buildingid", value: "376108" }])))).flat();
    const vResult = normaliseBatch({ mapping: VIOLATIONS, timezone: "America/New_York", rows: vRows, loadedAt: (violations[0] as Fixture).recordedAt, now: new Date((violations[0] as Fixture).recordedAt) });
    expect(vResult.records.length + vResult.rejects.length).toBe(16);
    for (const record of vResult.records) expect(CivicRecordSchema.safeParse(record).success, record.id).toBe(true);
    for (const place of vResult.places) expect(PlaceSchema.safeParse(place).success).toBe(true);
  });

  it("compares the number column buildingid with a quoted literal (V19), in one page of the default size", async () => {
    const columns = jsonAt("cities/nyc/fixtures/housing-violations.columns.json") as Array<{ fieldName: string; dataTypeName: string }>;
    expect(columns.find((c) => c.fieldName === "buildingid")?.dataTypeName).toBe("number");
    const { replay, adapter } = adapterFor(entry("socrata", "nyc-violations-rows"));
    const pages = await collect(adapter.fetchRows(VIOLATIONS.source, rowQueryFor(VIOLATIONS, [{ column: "buildingid", value: "376108" }])));
    expect(pages.map((p) => p.length)).toEqual([16]);
    expect(replay.requests).toHaveLength(1);
    expect(params(replay.requests[0]?.url ?? "").get("$where")).toBe("buildingid = '376108'");
    expect(params(replay.requests[0]?.url ?? "").get("$limit")).toBe("1000");
  });

  it("lists the columns in the published order, the same as the saved column list", async () => {
    const { adapter } = adapterFor(entry("socrata", "nyc-restaurants-columns"));
    expect(await adapter.listColumns(RESTAURANTS.source)).toEqual(jsonAt("cities/nyc/fixtures/restaurant-inspections.columns.json"));
  });

  it("reads rowsUpdatedAt as an ISO date-time in UTC and the count as rowCount (V11, V15)", async () => {
    const { replay, adapter } = adapterFor(entry("socrata", "nyc-restaurants-meta"));
    expect(await adapter.getDatasetMeta(RESTAURANTS.source)).toEqual({ updatedAt: "2026-11-23T23:06:06.000Z", rowCount: 296_232 });
    expect(replay.requests.map((r) => new URL(r.url).pathname).sort()).toEqual(["/api/views/43nn-pn8j.json", "/resource/43nn-pn8j.json"]);
  });

  it("leaves updatedAt out when the view document has no rowsUpdatedAt", async () => {
    const [view, count] = entry("socrata", "nyc-restaurants-meta") as [Fixture, Fixture];
    const { adapter } = adapterFor([withResponse(view, { body: {} }), count]);
    expect(await adapter.getDatasetMeta(RESTAURANTS.source)).toEqual({ rowCount: 296_232 });
  });

  it("reads only the view document with rowCount false, and gives no rowCount (C48)", async () => {
    const [view] = entry("socrata", "nyc-restaurants-meta") as [Fixture, Fixture];
    const { replay, adapter } = adapterFor([view]);
    expect(await adapter.getDatasetMeta(RESTAURANTS.source, { rowCount: false })).toEqual({ updatedAt: "2026-11-23T23:06:06.000Z" });
    expect(replay.requests.map((r) => new URL(r.url).pathname)).toEqual(["/api/views/43nn-pn8j.json"]);
  });

  it("keeps the update time and leaves rowCount out when the count fails, and rejects with the view's problem when the view fails (C48)", async () => {
    const [view, count] = entry("socrata", "nyc-restaurants-meta") as [Fixture, Fixture];
    const failed = adapterFor([view, withResponse(count, { status: 500, body: {} })]);
    expect(await failed.adapter.getDatasetMeta(RESTAURANTS.source)).toEqual({ updatedAt: "2026-11-23T23:06:06.000Z" });
    expect(failed.replay.requests.filter((r) => new URL(r.url).pathname === "/resource/43nn-pn8j.json")).toHaveLength(2);
    const drifted = adapterFor([view, withResponse(count, { status: 400, body: { errorCode: "query.soql.no-such-column", data: { column: "n" } } })]);
    expect(await drifted.adapter.getDatasetMeta(RESTAURANTS.source)).toEqual({ updatedAt: "2026-11-23T23:06:06.000Z" });
    const missing = { status: 404, body: { code: "dataset.missing", error: true, message: "not found" } };
    const down = adapterFor([withResponse(view, missing), count]);
    expect(await rejection(down.adapter.getDatasetMeta(RESTAURANTS.source))).toMatchObject({ code: "not-found", status: 404, endpoint: "https://data.cityofnewyork.us/api/views/43nn-pn8j.json" });
    // Both requests were made, in parallel, as before.
    expect(down.replay.requests.map((r) => new URL(r.url).pathname).sort()).toEqual(["/api/views/43nn-pn8j.json", "/resource/43nn-pn8j.json"]);
    expect(await rejection(down.adapter.getDatasetMeta(RESTAURANTS.source, { rowCount: false }))).toMatchObject({ code: "not-found", status: 404 });
  });

  it("discards cachedContents from column lists, and owner, tableAuthor and columns from the view document (V12)", async () => {
    const MARKED = "\u00A7planted\u00A7";
    const [columns] = entry("socrata", "nyc-restaurants-columns") as [Fixture];
    const [view, count] = entry("socrata", "nyc-restaurants-meta") as [Fixture, Fixture];
    const withCached = (columns.response.body as Array<Record<string, unknown>>).map((c) => ({ ...c, id: 1, cachedContents: { top: [{ item: MARKED, count: 3 }], largest: MARKED, smallest: MARKED } }));
    const fullView = { ...(view.response.body as object), id: "43nn-pn8j", owner: { id: "abcd-0001", displayName: MARKED }, tableAuthor: { id: "abcd-0002", displayName: MARKED }, columns: withCached };
    const { adapter } = adapterFor([withResponse(columns, { body: withCached }), withResponse(view, { body: fullView }), count]);
    const listed = await adapter.listColumns(RESTAURANTS.source);
    expect(listed.every((c) => Object.keys(c).sort().join() === "dataTypeName,fieldName,name")).toBe(true);
    const meta = await adapter.getDatasetMeta(RESTAURANTS.source);
    expect(Object.keys(meta).sort()).toEqual(["rowCount", "updatedAt"]);
    expect(JSON.stringify([listed, meta])).not.toContain(MARKED);
  });

  it("reports HTTP 400 query.soql.no-such-column as schema-drift naming the column (V17)", async () => {
    const { adapter } = adapterFor(entry("socrata", "nyc-restaurants-drift"));
    const query = { ...rowsQuery(), columns: ["camis", "no_such_column"] };
    const error = await rejection(collect(adapter.fetchRows(RESTAURANTS.source, query)));
    expect(error).toBeInstanceOf(PortalError);
    expect(error).toMatchObject({ code: "schema-drift", status: 400, portalCode: "query.soql.no-such-column", columns: ["no_such_column"], endpoint: ROWS_ENDPOINT, attempts: 1 });
    expect((error as PortalError).message).toBe(`socrata ${ROWS_ENDPOINT}: schema-drift (HTTP 400, query.soql.no-such-column), column "no_such_column"`);
  });

  it("reports HTTP 404 as not-found", async () => {
    const source: Source = { ...RESTAURANTS.source, id: "zzzz-zzzz" } as Source;
    const { adapter } = adapterFor(entry("socrata", "nyc-restaurants-missing"));
    const error = await rejection(collect(adapter.fetchRows(source, rowsQuery())));
    expect(error).toMatchObject({ code: "not-found", status: 404, portalCode: "dataset.missing", endpoint: "https://data.cityofnewyork.us/resource/zzzz-zzzz.json" });
  });

  it("searches a house number and street with $where, $group and $order on the place columns, and parses back to the plan", async () => {
    const fixtures = entry("socrata", "nyc-restaurants-search-address");
    const { replay, adapter } = adapterFor(fixtures);
    const query = searchQueryFor(RESTAURANTS, "2315 Broadway", 5);
    const hits = await adapter.searchAddresses(RESTAURANTS.source, query);
    expect(hits).toEqual((fixtures[1] as Fixture).response.body);
    expect(hits.map((h) => h.camis)).toContain(CAMIS);
    const p = params(replay.requests[1]?.url ?? "");
    const columns = placeColumns(RESTAURANTS).join(",");
    expect([p.get("$select"), p.get("$group"), p.get("$order"), p.get("$limit")]).toEqual([columns, columns, columns, "5"]);
    const types = columnTypes(jsonAt("cities/nyc/fixtures/restaurant-inspections.columns.json") as Array<{ fieldName: string; dataTypeName: string }>);
    expect(parseSoqlPlan(p.get("$where") ?? "", types)).toEqual({ ok: true, value: buildSearchPlan(query, types) });
    for (const hit of hits) for (const key of Object.keys(hit)) expect(placeColumns(RESTAURANTS)).toContain(key);
  });

  it("searches a trade-name prefix through the trade-name branch", async () => {
    const { replay, adapter } = adapterFor(entry("socrata", "nyc-restaurants-search-name"));
    const hits = await adapter.searchAddresses(RESTAURANTS.source, searchQueryFor(RESTAURANTS, "5 Napkin", 5));
    expect(hits.map((h) => h.camis)).toContain(CAMIS);
    expect(params(replay.requests[1]?.url ?? "").get("$where")).toContain("starts_with(upper(dba), '5 NAPKIN')");
  });

  it("searches New York violations with an exact house number and a street prefix (V19)", async () => {
    const fixtures = entry("socrata", "nyc-violations-search");
    const replay = fakeFetch(fixtures);
    const adapter = createAdapters({ ...quiet, fetch: replay.fetch }).for(VIOLATIONS.source);
    const hits = await adapter.searchAddresses(VIOLATIONS.source, searchQueryFor(VIOLATIONS, "413 CENTRAL PARK", 10));
    expect(hits.length).toBeGreaterThan(0);
    expect(params(replay.requests[1]?.url ?? "").get("$where")).toBe("(upper(housenumber) = '413' AND starts_with(upper(streetname), 'CENTRAL PARK'))");
  });

  it("makes no request for search text that cleans to nothing", async () => {
    const { replay, adapter } = adapterFor([]);
    expect(await adapter.searchAddresses(RESTAURANTS.source, searchQueryFor(RESTAURANTS, " %_% ", 5))).toEqual([]);
    expect(replay.requests).toEqual([]);
  });

  it("never sends $q, whatever the operation", async () => {
    const all = [
      ...entry("socrata", "nyc-restaurants-columns"),
      ...entry("socrata", "nyc-restaurants-meta"),
      ...entry("socrata", "nyc-restaurants-rows"),
      ...entry("socrata", "nyc-restaurants-search-address").slice(1),
      ...entry("socrata", "nyc-restaurants-search-name").slice(1),
    ];
    const { replay, adapter } = adapterFor(all);
    await adapter.listColumns(RESTAURANTS.source);
    await adapter.getDatasetMeta(RESTAURANTS.source);
    await collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery()));
    await adapter.searchAddresses(RESTAURANTS.source, searchQueryFor(RESTAURANTS, "2315 Broadway", 5));
    await adapter.searchAddresses(RESTAURANTS.source, searchQueryFor(RESTAURANTS, "5 Napkin", 5));
    expect(replay.requests.length).toBe(11);
    for (const r of replay.requests) expect([...params(r.url).keys()]).not.toContain("$q");
  });

  it("sends a configured app token only as the X-App-Token header, never in a URL or a message", async () => {
    const all = [...entry("socrata", "nyc-restaurants-meta"), ...entry("socrata", "nyc-restaurants-rows"), ...entry("socrata", "nyc-restaurants-drift")];
    const { replay, adapter } = adapterFor(all, {}, TOKEN);
    await adapter.getDatasetMeta(RESTAURANTS.source);
    await collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery()));
    const error = await rejection(collect(adapter.fetchRows(RESTAURANTS.source, { ...rowsQuery(), columns: ["camis", "no_such_column"] })));
    expect(replay.requests.length).toBe(9);
    for (const r of replay.requests) {
      expect(r.token).toBe(TOKEN);
      expect(r.url).not.toContain(TOKEN);
    }
    expect(String(error)).not.toContain(TOKEN);
  });

  it("sends no X-App-Token header when no token is configured", async () => {
    const { replay, adapter } = adapterFor(entry("socrata", "nyc-restaurants-meta"));
    await adapter.getDatasetMeta(RESTAURANTS.source);
    expect(replay.requests.every((r) => r.token === undefined)).toBe(true);
  });
});

describe("the Socrata adapter's paging checks, with changed recordings", () => {
  it("stops with data-changed when a later page carries another Last-Modified", async () => {
    const fixtures = entry("socrata", "nyc-restaurants-rows").map((f, i) => (i === 2 ? withResponse(f, { headers: { ...f.response.headers, "last-modified": "Tue, 24 Nov 2026 01:00:00 GMT" } }) : f));
    const { adapter } = adapterFor(fixtures);
    const seen: number[] = [];
    const error = await rejection(
      (async () => {
        for await (const page of adapter.fetchRows(RESTAURANTS.source, rowsQuery())) seen.push(page.length);
      })(),
    );
    expect(error).toMatchObject({ code: "data-changed" });
    expect(seen).toEqual([2, 2]);
  });

  it("without Last-Modified, reads rowsUpdatedAt, reads the first page again, and reads rowsUpdatedAt after the last page", async () => {
    const rows = entry("socrata", "nyc-restaurants-rows").map((f) => withResponse(f, { headers: { "content-type": f.response.headers["content-type"] ?? "application/json" } }));
    const [view] = entry("socrata", "nyc-restaurants-meta") as [Fixture];
    const { replay, adapter } = adapterFor([view, ...rows]);
    const pages = await collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery()));
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 2, 2, 0]);
    const steps = replay.requests.map((r) => (new URL(r.url).pathname.startsWith("/api/views/") ? "view" : `rows@${params(r.url).get("$offset")}`));
    expect(steps).toEqual(["rows@0", "view", "rows@0", "rows@2", "rows@4", "rows@6", "rows@8", "rows@10", "view"]);
  });

  it("without Last-Modified, stops with data-changed when rowsUpdatedAt changes during the read", async () => {
    const rows = entry("socrata", "nyc-restaurants-rows").map((f) => withResponse(f, { headers: {} }));
    const [view] = entry("socrata", "nyc-restaurants-meta") as [Fixture];
    const later = withResponse(view, { body: { rowsUpdatedAt: 1_795_475_167 } });
    const { adapter } = adapterFor([view, later, ...rows]);
    expect(await rejection(collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery())))).toMatchObject({ code: "data-changed" });
  });

  it("stops with paging-inconsistent when a page repeats a row identifier", async () => {
    const fixtures = entry("socrata", "nyc-restaurants-rows");
    const first = bodyRows([fixtures[0] as Fixture]);
    const changed = fixtures.map((f, i) => (i === 1 ? withResponse(f, { body: [(f.response.body as unknown[])[0], first[0]] }) : f));
    const { adapter } = adapterFor(changed);
    expect(await rejection(collect(adapter.fetchRows(RESTAURANTS.source, rowsQuery())))).toMatchObject({ code: "paging-inconsistent" });
  });
});

describe("the Socrata adapter's other rules", () => {
  it("keeps the column list for 15 minutes, then reads it again", async () => {
    let now = Date.parse("2026-11-24T06:00:00.000Z");
    const { replay, adapter } = adapterFor(entry("socrata", "nyc-restaurants-columns"), { now: () => new Date(now) });
    await adapter.listColumns(RESTAURANTS.source);
    now += 899_999;
    await adapter.listColumns(RESTAURANTS.source);
    expect(replay.requests).toHaveLength(1);
    now += 1;
    await adapter.listColumns(RESTAURANTS.source);
    expect(replay.requests).toHaveLength(2);
  });

  it("refuses a query that names a blocked field, and a source block of another form, before any request", async () => {
    const { replay, adapter } = adapterFor([]);
    const blocked = await rejection(collect(adapter.fetchRows(RESTAURANTS.source, { ...rowsQuery(), columns: ["camis", "phone"] })));
    expect(blocked).toMatchObject({ code: "invalid-query", columns: ["phone"], attempts: 0 });
    const ckan: Source = { portal: "ckan", baseUrl: "https://data.boston.gov", resourceId: "800a2663-1d6a-46e7-9356-bedb70f5332c", landingUrl: "https://data.boston.gov/" };
    expect(await rejection(adapter.listColumns(ckan))).toMatchObject({ code: "invalid-query", portal: "socrata" });
    expect(replay.requests).toEqual([]);
  });

  it("retries HTTP 202, built from the documented shape (V4), then reads the recorded answer", async () => {
    const [columns] = entry("socrata", "nyc-restaurants-columns") as [Fixture];
    const { replay, adapter } = adapterFor([withResponse(columns, { status: 202, body: {} }), columns]);
    expect(await adapter.listColumns(RESTAURANTS.source)).toHaveLength(31);
    expect(replay.requests).toHaveLength(2);
  });

  it("stops with throttled after HTTP 429 on every attempt, built from the documented shape (V5)", async () => {
    const [columns] = entry("socrata", "nyc-restaurants-columns") as [Fixture];
    const { replay, adapter } = adapterFor([withResponse(columns, { status: 429, body: {} })]);
    expect(await rejection(adapter.listColumns(RESTAURANTS.source))).toMatchObject({ code: "throttled", status: 429, attempts: 2 });
    expect(replay.requests).toHaveLength(2);
  });
});
