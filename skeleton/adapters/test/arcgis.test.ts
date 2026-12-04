import { CivicRecordSchema, normaliseBatch, PlaceSchema, requestedColumns, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { arcgisConditions, arcgisFailure, renderArcgisPlan, statesUtc, UTC_TIME_REFERENCE } from "../src/arcgis";
import { PortalError } from "../src/errors";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { buildSearchPlan, columnTypes } from "../src/search";
import type { AdapterContext, Source } from "../src/types";
import { parseArcgisEquals, parseArcgisPlan } from "./dialects";
import { fakeFetch, type Fixture } from "./fake-fetch";
import { DETROIT_UTC_TIME_REFERENCE, encodeArcgis, fakeArcgis, type LogicalTable } from "./fake-portals";
import { collect, entry, jsonAt, mappingAt, rejection, withResponse } from "./recorded";

const MAPPING_PATH = "skeleton/adapters/test/fixtures/mappings/detroit-blight-tickets.mapping.json";
const DETROIT = mappingAt(MAPPING_PATH);
const SERVICE = "https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/blight_tickets/FeatureServer";
const LAYER = `${SERVICE}/0`;
const QUERY = `${LAYER}/query`;
const PARCEL = "05000047-9";
const NEIGHBORHOOD = "Downtown";
const TIMEZONE = "America/Detroit";
const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };
const UNSUPPORTED_UTC = `arcgis ${LAYER}: unsupported, the layer does not state UTC as its date time reference`;

const adapterFor = (fixtures: readonly Fixture[], context: AdapterContext = {}, options: { failTest?: boolean } = {}) => {
  const replay = fakeFetch(fixtures, options);
  const adapter = createAdapters({ ...quiet, ...context, fetch: replay.fetch }).for(DETROIT.source);
  return { replay, adapter };
};

const params = (url: string): URLSearchParams => new URL(url).searchParams;
const path = (url: string): string => new URL(url).pathname;
const isLayer = (url: string): boolean => !path(url).endsWith("/query");
const rowsQuery = (pageSize = 2) =>
  rowQueryFor(
    DETROIT,
    [
      { column: "parcel_id", value: PARCEL },
      { column: "neighborhood", value: NEIGHBORHOOD },
    ],
    pageSize,
  );
type Body = Record<string, unknown>;
const bodyOf = (f: Fixture): Body => f.response.body as Body;
const layerDoc = (): Fixture => entry("arcgis", "detroit-blight-columns")[0] as Fixture;
const withLayer = (f: Fixture, change: (body: Body) => Body): Fixture => withResponse(f, { body: change(structuredClone(bodyOf(f))) });
const attributesOf = (fixtures: readonly Fixture[]): Array<Record<string, unknown>> =>
  fixtures.filter((f) => !isLayer(f.request.url)).flatMap((f) => ((bodyOf(f).features as Array<{ attributes: Record<string, unknown> }> | undefined) ?? []).map((x) => x.attributes));
const withoutOid = (row: Record<string, unknown>): RawRow => Object.fromEntries(Object.entries(row).filter(([k, v]) => k !== "OBJECTID" && v !== null)) as RawRow;
const savedColumns = () => jsonAt("skeleton/adapters/test/fixtures/mappings/detroit-blight-tickets.columns.json") as Array<{ fieldName: string; name: string; dataTypeName: string }>;

describe("the ArcGIS adapter, with recordings of Detroit's Blight Tickets layer", () => {
  it("lists the columns as saved beside the test mapping, without the object ID field", async () => {
    const fixtures = entry("arcgis", "detroit-blight-columns");
    const fields = (bodyOf(fixtures[0] as Fixture).fields as Array<{ name: string; type: string }>).map((f) => f.name);
    expect(bodyOf(fixtures[0] as Fixture).objectIdField).toBe("OBJECTID");
    expect(fields).toContain("OBJECTID");
    const { replay, adapter } = adapterFor(fixtures);
    const columns = await adapter.listColumns(DETROIT.source);
    expect(columns).toEqual(savedColumns());
    expect(columns.map((c) => c.fieldName)).toEqual(fields.filter((f) => f !== "OBJECTID"));
    expect(columns.find((c) => c.fieldName === "ticket_issued_date")).toEqual({ fieldName: "ticket_issued_date", name: "Ticket Issued Date", dataTypeName: "calendar_date" });
    expect(columns.find((c) => c.fieldName === "ticket_issued_time")?.dataTypeName).toBe("arcgis:esriFieldTypeTimeOnly");
    expect([...params(replay.requests[0]?.url ?? "").entries()]).toEqual([["f", "json"]]);
  });

  it("records the column list with an entry that blocks exactly the mapping's blocked fields and reads the mapping's source (decision 18)", () => {
    const plan = jsonAt("skeleton/adapters/test/fixtures/plan.json") as { entries: Array<Record<string, unknown>> };
    const columnList = plan.entries.find((e) => e.name === "detroit-blight-columns");
    expect(columnList).toMatchObject({ operation: "listColumns", source: DETROIT.source });
    expect(columnList).not.toHaveProperty("mapping");
    expect([...(columnList?.blockedFields as string[])].sort()).toEqual([...DETROIT.blockedFields].sort());
    expect(layerDoc()).toMatchObject({ blockedFields: columnList?.blockedFields });
    // V43 and task 8.2: inspector_name, every property_owner_ column of the recorded list and ordinance_description;
    // and zip_code, which the layer describes as the zip code where the ticket was mailed (V53, task 8.4).
    const owners = savedColumns().map((c) => c.fieldName).filter((c) => c.startsWith("property_owner_"));
    expect(owners).toHaveLength(10);
    expect([...DETROIT.blockedFields].sort()).toEqual(["inspector_name", "ordinance_description", "zip_code", ...owners].sort());
    expect(DETROIT.fields.postcode).toBeUndefined();
  });

  it("states UTC in every recorded layer document exactly in the form the adapter accepts (V47, task 8.2)", () => {
    const documents = ["columns", "meta", "rows", "drift", "search"].flatMap((name) => entry("arcgis", `detroit-blight-${name}`)).filter((f) => isLayer(f.request.url));
    expect(documents).toHaveLength(7);
    for (const f of documents) {
      expect(bodyOf(f).dateFieldsTimeReference).toEqual(UTC_TIME_REFERENCE);
      expect(statesUtc(bodyOf(f))).toBe(true);
    }
    expect(UTC_TIME_REFERENCE).toEqual(DETROIT_UTC_TIME_REFERENCE);
  });

  it("reads one parcel over five pages of page size 2 while exceededTransferLimit is true, ordered by OBJECTID, and removes OBJECTID from every row", async () => {
    const fixtures = entry("arcgis", "detroit-blight-rows");
    const { replay, adapter } = adapterFor(fixtures);
    const pages = await collect(adapter.fetchRows(DETROIT.source, rowsQuery()));
    expect(pages.map((p) => p.length)).toEqual([2, 2, 2, 2, 1]);
    expect(replay.uses).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    // The layer document, the first page, the version, the first page again, the rest, and the version once more.
    const steps = replay.requests.map((r) => (isLayer(r.url) ? "version" : `rows@${params(r.url).get("resultOffset")}`));
    expect(steps).toEqual(["version", "rows@0", "version", "rows@0", "rows@2", "rows@4", "rows@6", "rows@8", "version"]);
    const queries = fixtures.filter((f) => !isLayer(f.request.url));
    expect(queries.map((f) => bodyOf(f).exceededTransferLimit)).toEqual([true, true, true, true, true, undefined]);
    for (const r of replay.requests.filter((x) => !isLayer(x.url))) {
      const p = params(r.url);
      expect(p.get("outFields")).toBe([...requestedColumns(DETROIT), "OBJECTID"].join(","));
      expect(parseArcgisEquals(p.get("where") ?? "")).toEqual({
        ok: true,
        value: [
          { column: "parcel_id", value: PARCEL, quoted: true },
          { column: "neighborhood", value: NEIGHBORHOOD, quoted: true },
        ],
      });
      expect([p.get("orderByFields"), p.get("resultRecordCount"), p.get("returnGeometry"), p.get("f")]).toEqual(["OBJECTID ASC", "2", "false", "json"]);
      expect([...p.keys()].sort()).toEqual(["f", "orderByFields", "outFields", "resultOffset", "resultRecordCount", "returnGeometry", "where"]);
    }
    const rows = pages.flat();
    const first = attributesOf([queries[0] as Fixture]);
    const rest = attributesOf(queries.slice(1));
    expect(rest.slice(0, 2)).toEqual(first);
    expect(rows).toEqual(rest.map(withoutOid));
    expect(new Set(rest.map((r) => r.OBJECTID)).size).toBe(9);
    const allowed = new Set(requestedColumns(DETROIT));
    for (const row of rows) for (const key of Object.keys(row)) expect(allowed.has(key), key).toBe(true);
  });

  it("asks for no geometry, and no recorded feature carries one (requirement 3.5)", async () => {
    const all = ["meta", "rows", "drift", "search"].flatMap((name) => entry("arcgis", `detroit-blight-${name}`));
    const queries = all.filter((f) => !isLayer(f.request.url) && params(f.request.url).get("returnCountOnly") !== "true");
    expect(queries.length).toBeGreaterThan(6);
    for (const f of queries) expect(params(f.request.url).get("returnGeometry"), f.request.url).toBe("false");
    for (const f of all) for (const feature of (bodyOf(f).features as unknown[] | undefined) ?? []) expect(feature).not.toHaveProperty("geometry");
  });

  it("passes date-only values and numbers through as the layer sent them, and gives records and places that pass CivicRecordSchema and PlaceSchema", async () => {
    const fixtures = entry("arcgis", "detroit-blight-rows");
    const { adapter } = adapterFor(fixtures);
    const rows = (await collect(adapter.fetchRows(DETROIT.source, rowsQuery()))).flat();
    expect(rows).toHaveLength(9);
    for (const row of rows) {
      expect(row.ticket_issued_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof row.ticket_id).toBe("number");
      expect(typeof row.latitude).toBe("number");
      expect(row.parcel_id).toBe(PARCEL);
    }
    const recordedAt = (fixtures[0] as Fixture).recordedAt;
    const result = normaliseBatch({ mapping: DETROIT, timezone: TIMEZONE, rows, loadedAt: recordedAt, now: new Date(recordedAt) });
    expect(result.records.length + result.rejects.length).toBe(rows.length);
    expect(result.records.length).toBeGreaterThan(0);
    for (const record of result.records) {
      expect(CivicRecordSchema.safeParse(record).success, record.id).toBe(true);
      const row = rows.find((r) => record.id === `detroit:blight-tickets:${String(r.ticket_id)}`);
      expect(record.eventDate).toBe(row?.ticket_issued_date);
    }
    expect(result.places.map((p) => p.placeId)).toEqual([`detroit:parcel:${PARCEL}`]);
    for (const place of result.places) expect(PlaceSchema.safeParse(place).success).toBe(true);
  });

  it("reads editingInfo.lastEditDate from a fresh layer document as UTC, and the count as rowCount", async () => {
    const fixtures = entry("arcgis", "detroit-blight-meta");
    const { replay, adapter } = adapterFor(fixtures);
    const meta = await adapter.getDatasetMeta(DETROIT.source);
    const editingInfo = bodyOf(fixtures[0] as Fixture).editingInfo as { lastEditDate: number };
    expect(meta).toEqual({ updatedAt: new Date(editingInfo.lastEditDate).toISOString(), rowCount: bodyOf(fixtures[1] as Fixture).count });
    expect(meta.rowCount).toBeGreaterThan(900_000);
    expect(replay.requests.map((r) => r.url)).toEqual([`${LAYER}?f=json`, `${QUERY}?where=1%3D1&returnCountOnly=true&f=json`]);
  });

  it("reads only the fresh layer document with rowCount false, and gives no rowCount (C48)", async () => {
    const [layer] = entry("arcgis", "detroit-blight-meta") as [Fixture, Fixture];
    const { replay, adapter } = adapterFor([layer]);
    const editingInfo = bodyOf(layer).editingInfo as { lastEditDate: number };
    expect(await adapter.getDatasetMeta(DETROIT.source, { rowCount: false })).toEqual({ updatedAt: new Date(editingInfo.lastEditDate).toISOString() });
    expect(replay.requests.map((r) => r.url)).toEqual([`${LAYER}?f=json`]);
  });

  it("keeps the update time and leaves rowCount out when the count fails, and rejects when the layer document fails (C48)", async () => {
    const [layer, count] = entry("arcgis", "detroit-blight-meta") as [Fixture, Fixture];
    const editingInfo = bodyOf(layer).editingInfo as { lastEditDate: number };
    const failed = adapterFor([layer, withResponse(count, { status: 500, body: {} })]);
    expect(await failed.adapter.getDatasetMeta(DETROIT.source)).toEqual({ updatedAt: new Date(editingInfo.lastEditDate).toISOString() });
    expect(failed.replay.requests.map((r) => isLayer(r.url))).toEqual([true, false, false]);
    const down = adapterFor([withResponse(layer, { status: 404, body: {} }), count]);
    expect(await rejection(down.adapter.getDatasetMeta(DETROIT.source))).toMatchObject({ code: "not-found", status: 404, endpoint: LAYER });
    expect(await rejection(down.adapter.getDatasetMeta(DETROIT.source, { rowCount: false }))).toMatchObject({ code: "not-found", status: 404, endpoint: LAYER });
    expect(down.replay.requests.every((r) => isLayer(r.url))).toBe(true);
  });

  it("reads the layer document fresh for metadata, while the column list is kept for 15 minutes", async () => {
    let now = Date.parse("2026-11-26T20:00:00.000Z");
    const [layer, count] = entry("arcgis", "detroit-blight-meta") as [Fixture, Fixture];
    const { replay, adapter } = adapterFor([layer, count], { now: () => new Date(now) });
    await adapter.listColumns(DETROIT.source);
    now += 899_999;
    await adapter.listColumns(DETROIT.source);
    expect(replay.requests).toHaveLength(1);
    await adapter.getDatasetMeta(DETROIT.source);
    expect(replay.requests.map((r) => isLayer(r.url))).toEqual([true, true, false]);
    now += 899_999;
    await adapter.listColumns(DETROIT.source);
    expect(replay.requests).toHaveLength(3);
    now += 1;
    await adapter.listColumns(DETROIT.source);
    expect(replay.requests).toHaveLength(4);
  });

  it("searches the address with an UPPER LIKE prefix, distinct values ordered by the place columns, and parses back to the plan", async () => {
    const fixtures = entry("arcgis", "detroit-blight-search");
    const { replay, adapter } = adapterFor(fixtures);
    const query = searchQueryFor(DETROIT, "260 Schweitzer", 5);
    // The recorded search reached the layer's time limit: an error object with HTTP 200 that no rule names (V53).
    const error = await rejection(adapter.searchAddresses(DETROIT.source, query));
    expect(error).toMatchObject({ code: "rejected-query", status: 200, portalCode: "400", endpoint: QUERY, attempts: 1 });
    expect(replay.requests.map((r) => isLayer(r.url))).toEqual([true, false]);
    const p = params(replay.requests[1]?.url ?? "");
    const columns = placeColumns(DETROIT);
    expect(columns).toEqual(["address", "neighborhood", "parcel_id"]);
    expect(Object.fromEntries(p.entries())).toEqual({
      where: "UPPER(address) LIKE '260 SCHWEITZER%'",
      outFields: columns.join(","),
      returnDistinctValues: "true",
      orderByFields: columns.join(","),
      resultRecordCount: "5",
      returnGeometry: "false",
      f: "json",
    });
    const types = columnTypes(savedColumns());
    expect(parseArcgisPlan(p.get("where") ?? "", types)).toEqual({ ok: true, value: buildSearchPlan(query, types) });
  });

  it("never sends fullText, outFields=* or a token, whatever the operation (C19, requirement 3.1)", async () => {
    const all = ["columns", "meta", "rows", "search"].flatMap((name) => entry("arcgis", `detroit-blight-${name}`));
    const { replay, adapter } = adapterFor(all);
    await adapter.listColumns(DETROIT.source);
    await adapter.getDatasetMeta(DETROIT.source);
    await collect(adapter.fetchRows(DETROIT.source, rowsQuery()));
    await rejection(adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)));
    expect(replay.requests.length).toBeGreaterThan(10);
    for (const r of replay.requests) {
      const names = [...params(r.url).keys()];
      expect(names).not.toContain("fullText");
      expect(params(r.url).get("outFields") ?? "").not.toContain("*");
      expect(r.token).toBeUndefined();
      for (const blocked of DETROIT.blockedFields) expect(r.url.toLowerCase()).not.toContain(blocked.toLowerCase());
    }
  });
});

describe("the ArcGIS adapter's error objects with HTTP 200 (V40)", () => {
  it("reports 'outFields' parameter is invalid as schema-drift, without a column name", async () => {
    const { adapter } = adapterFor(entry("arcgis", "detroit-blight-drift"));
    const error = await rejection(collect(adapter.fetchRows(DETROIT.source, { ...rowsQuery(), columns: ["neighborhood", "no_such_field", "parcel_id"] })));
    expect(error).toBeInstanceOf(PortalError);
    expect(error).toMatchObject({ code: "schema-drift", status: 200, portalCode: "400", endpoint: QUERY, attempts: 1 });
    expect((error as PortalError).columns).toBeUndefined();
    expect((error as PortalError).message).toBe(`arcgis ${QUERY}: schema-drift (HTTP 200, 400)`);
  });

  it("reports a layer that was not found as not-found", async () => {
    const source = { ...DETROIT.source, layerId: 9 } as Source;
    const { replay, adapter } = adapterFor(entry("arcgis", "detroit-blight-missing"));
    const error = await rejection(collect(adapter.fetchRows(source, rowsQuery())));
    expect(error).toMatchObject({ code: "not-found", status: 200, portalCode: "400", endpoint: `${SERVICE}/9`, attempts: 1 });
    expect(replay.requests.map((r) => r.url)).toEqual([`${SERVICE}/9?f=json`]);
  });

  it("reports any other error object as rejected-query with one attempt: the recorded time-limit error, 'where' parameter is invalid, and code 400 with messageCode GWM_0026 (decision 6), the last two built from their documented and reported shapes", async () => {
    const [layer, search] = entry("arcgis", "detroit-blight-search") as [Fixture, Fixture];
    const query = searchQueryFor(DETROIT, "260 Schweitzer", 5);
    expect(await rejection(adapterFor([layer, search]).adapter.searchAddresses(DETROIT.source, query))).toMatchObject({ code: "rejected-query", attempts: 1 });
    const where = withResponse(search, { body: { error: { code: 400, message: "Cannot perform query. Invalid query parameters.", details: ["'where' parameter is invalid"] } } });
    expect(await rejection(adapterFor([layer, where]).adapter.searchAddresses(DETROIT.source, query))).toMatchObject({ code: "rejected-query", status: 200, portalCode: "400", attempts: 1 });
    const busy = withResponse(search, { body: { error: { code: 400, messageCode: "GWM_0026", message: "Too many requests", details: [] } } });
    const { replay, adapter } = adapterFor([layer, busy]);
    expect(await rejection(adapter.searchAddresses(DETROIT.source, query))).toMatchObject({ code: "rejected-query", portalCode: "400", attempts: 1 });
    expect(replay.requests).toHaveLength(2);
  });

  it("retries an error object with code 429 as throttled and one with code 503 as server-error, built from the outcome table", async () => {
    const [layer, count] = entry("arcgis", "detroit-blight-meta") as [Fixture, Fixture];
    const tooMany = { error: { code: 429, message: "Too many requests", details: [] } };
    const [searchLayer, search] = entry("arcgis", "detroit-blight-search") as [Fixture, Fixture];
    const t = adapterFor([searchLayer, withResponse(search, { body: tooMany })]);
    expect(await rejection(t.adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)))).toMatchObject({ code: "throttled", status: 200, portalCode: "429", attempts: 2 });
    expect(t.replay.requests).toHaveLength(3);
    // A count throttled on both attempts leaves rowCount out and keeps the update time (C48).
    const c = adapterFor([layer, withResponse(count, { body: tooMany })]);
    expect(await c.adapter.getDatasetMeta(DETROIT.source)).toEqual({ updatedAt: new Date((bodyOf(layer).editingInfo as { lastEditDate: number }).lastEditDate).toISOString() });
    expect(c.replay.requests).toHaveLength(3);
    const unavailable = withResponse(count, { body: { error: { code: 503, message: "", details: [] } } });
    const u = adapterFor([layer, unavailable, count]);
    expect((await u.adapter.getDatasetMeta(DETROIT.source)).rowCount).toBe(bodyOf(count).count);
    expect(u.replay.requests).toHaveLength(3);
  });

  it("reports HTTP 404 as not-found, other HTTP 4xx as rejected-query, and a body without the documented shape as malformed", async () => {
    const layer = layerDoc();
    expect(await rejection(adapterFor([withResponse(layer, { status: 404, body: {} })]).adapter.listColumns(DETROIT.source))).toMatchObject({ code: "not-found", status: 404 });
    expect(await rejection(adapterFor([withResponse(layer, { status: 403, body: {} })]).adapter.listColumns(DETROIT.source))).toMatchObject({ code: "rejected-query", status: 403 });
    expect(await rejection(adapterFor([withLayer(layer, ({ objectIdField: _oid, ...rest }) => rest)]).adapter.listColumns(DETROIT.source))).toMatchObject({ code: "malformed", status: 200 });
  });

  it("classifies error objects by their details only, and never by text it would copy", () => {
    const body = (details: unknown, code: unknown = 400) => ({ error: { code, message: "x", details } });
    expect(arcgisFailure({ status: 200, body: body(["'outFields' parameter is invalid"]) })).toEqual({ code: "schema-drift", portalCode: "400" });
    expect(arcgisFailure({ status: 200, body: body(["The requested layer (layerId: 9) was not found."]) })).toEqual({ code: "not-found", portalCode: "400" });
    expect(arcgisFailure({ status: 200, body: body(["Unable to perform query. Please check your parameters."]) })).toEqual({ code: "rejected-query", portalCode: "400" });
    expect(arcgisFailure({ status: 200, body: body("not a list", "x") })).toEqual({ code: "rejected-query" });
    expect(arcgisFailure({ status: 501, body: body([]) })).toEqual({ code: "server-error", portalCode: "400" });
    expect(arcgisFailure({ status: 404, body: undefined })).toEqual({ code: "not-found" });
    expect(arcgisFailure({ status: 401, body: undefined })).toEqual({ code: "rejected-query" });
    expect(arcgisFailure({ status: 501, body: undefined })).toBeUndefined();
  });
});

describe("the ArcGIS adapter's layer checks, with changed recordings", () => {
  const variants: Array<[string, (b: Body) => Body]> = [
    ["leaves out dateFieldsTimeReference", ({ dateFieldsTimeReference: _r, ...rest }) => rest],
    ["states another time zone", (b) => ({ ...b, dateFieldsTimeReference: { timeZone: "Eastern Standard Time", timeZoneIANA: "America/New_York", respectsDaylightSaving: true } })],
    ["states Detroit's UTC form with another key", (b) => ({ ...b, dateFieldsTimeReference: { ...DETROIT_UTC_TIME_REFERENCE, extra: true } })],
    ["states UTC without timeZoneIANA", (b) => ({ ...b, dateFieldsTimeReference: { timeZone: "UTC", respectsDaylightSaving: false } })],
    ["states UTC with respectsDaylightSaving true", (b) => ({ ...b, dateFieldsTimeReference: { ...DETROIT_UTC_TIME_REFERENCE, respectsDaylightSaving: true } })],
    ["states UTC as text", (b) => ({ ...b, dateFieldsTimeReference: "UTC" })],
  ];

  for (const [name, change] of variants) {
    it(`refuses a layer document changed so that it ${name} as unsupported in fetchRows, searchAddresses and getDatasetMeta, while listColumns answers (decisions 15 and 16)`, async () => {
      const layer = withLayer(layerDoc(), change);
      const { replay, adapter } = adapterFor([layer]);
      const operations = [
        () => collect(adapter.fetchRows(DETROIT.source, rowsQuery())),
        () => adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)),
        () => adapter.getDatasetMeta(DETROIT.source),
        () => adapter.getDatasetMeta(DETROIT.source, { rowCount: false }),
      ];
      for (const operation of operations) {
        const error = await rejection(operation());
        expect(error).toBeInstanceOf(PortalError);
        expect(error).toMatchObject({ code: "unsupported", portal: "arcgis", endpoint: LAYER });
        expect((error as PortalError).message).toBe(UNSUPPORTED_UTC);
      }
      expect(await adapter.listColumns(DETROIT.source)).toEqual(savedColumns());
      // Only layer documents were read: no query reached the layer.
      expect(replay.requests.every((r) => isLayer(r.url))).toBe(true);
    });
  }

  it("reads a layer whose dateFieldsTimeReference is null as stating UTC (V48, decision 16)", async () => {
    const fixtures = entry("arcgis", "detroit-blight-rows").map((f) => (isLayer(f.request.url) ? withLayer(f, (b) => ({ ...b, dateFieldsTimeReference: null })) : f));
    const rows = (await collect(adapterFor(fixtures).adapter.fetchRows(DETROIT.source, rowsQuery()))).flat();
    expect(rows).toHaveLength(9);
    const [layer, count] = entry("arcgis", "detroit-blight-meta") as [Fixture, Fixture];
    const meta = await adapterFor([withLayer(layer, (b) => ({ ...b, dateFieldsTimeReference: null })), count]).adapter.getDatasetMeta(DETROIT.source);
    expect(meta.rowCount).toBe(bodyOf(count).count);
  });

  it("refuses a layer without pagination as unsupported for fetchRows, and one without distinct values for searchAddresses", async () => {
    const noPaging = withLayer(layerDoc(), (b) => ({ ...b, advancedQueryCapabilities: { supportsPagination: false, supportsDistinct: true } }));
    const p = adapterFor([noPaging]);
    const error = await rejection(collect(p.adapter.fetchRows(DETROIT.source, rowsQuery())));
    expect(error).toMatchObject({ code: "unsupported", endpoint: LAYER, attempts: 0 });
    expect((error as PortalError).message).toContain("does not support pagination");
    const noDistinct = withLayer(layerDoc(), ({ advancedQueryCapabilities: _a, ...rest }) => rest);
    const d = adapterFor([noDistinct]);
    expect(await rejection(collect(d.adapter.fetchRows(DETROIT.source, rowsQuery())))).toMatchObject({ code: "unsupported" });
    const search = await rejection(d.adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)));
    expect((search as PortalError).message).toContain("does not support distinct values");
    expect([...p.replay.requests, ...d.replay.requests].every((r) => isLayer(r.url))).toBe(true);
  });

  it("caps resultRecordCount at the layer's maxRecordCount (V33, V38)", async () => {
    // No recording asks for 1 000 rows, so the fake fetch refuses the query; only the request itself is checked.
    const { replay, adapter } = adapterFor([layerDoc()], {}, { failTest: false });
    await rejection(collect(adapter.fetchRows(DETROIT.source, rowsQuery(50_000))));
    expect(params(replay.requests[1]?.url ?? "").get("resultRecordCount")).toBe("1000");
    const small = adapterFor([withLayer(layerDoc(), (b) => ({ ...b, maxRecordCount: 3 }))], {}, { failTest: false });
    await rejection(small.adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)));
    expect(params(small.replay.requests[1]?.url ?? "").get("resultRecordCount")).toBe("3");
  });

  it("stops with data-changed when lastEditDate changes during the read", async () => {
    const fixtures = entry("arcgis", "detroit-blight-rows");
    const changed = fixtures.map((f, i) => (i === 8 ? withLayer(f, (b) => ({ ...b, editingInfo: { lastEditDate: 1_795_723_118_200 } })) : f));
    expect(await rejection(collect(adapterFor(changed).adapter.fetchRows(DETROIT.source, rowsQuery())))).toMatchObject({ code: "data-changed", portal: "arcgis" });
  });

  it("stops with paging-inconsistent when a page repeats an OBJECTID already read", async () => {
    const fixtures = entry("arcgis", "detroit-blight-rows");
    const repeated = attributesOf([fixtures[3] as Fixture])[0];
    const changed = fixtures.map((f, i) => {
      if (i !== 4) return f;
      const body = bodyOf(f);
      const features = body.features as Array<{ attributes: unknown }>;
      return withResponse(f, { body: { ...body, features: [features[0], { attributes: repeated }] } });
    });
    expect(await rejection(collect(adapterFor(changed).adapter.fetchRows(DETROIT.source, rowsQuery())))).toMatchObject({ code: "paging-inconsistent" });
  });
});

describe("the ArcGIS adapter's row conditions", () => {
  const types = columnTypes(savedColumns());

  it("compares a number column with a bare numeric literal, and makes no query for a value that cannot match a number column", async () => {
    expect(types.ticket_id).toBe("number");
    const { replay, adapter } = adapterFor([layerDoc()], {}, { failTest: false });
    await rejection(collect(adapter.fetchRows(DETROIT.source, rowQueryFor(DETROIT, [{ column: "ticket_id", value: "12345" }, { column: "parcel_id", value: "O'HARA \\ 1" }]))));
    const where = params(replay.requests[1]?.url ?? "").get("where") ?? "";
    expect(where).toBe("ticket_id = 12345 AND parcel_id = 'O''HARA \\ 1'");
    expect(parseArcgisEquals(where)).toEqual({ ok: true, value: [{ column: "ticket_id", value: "12345", quoted: false }, { column: "parcel_id", value: "O'HARA \\ 1", quoted: true }] });
    const before = replay.requests.length;
    for (const value of ["12a", "1 OR 1=1", "", "1e5", "0x10", "1.", ".5"]) {
      expect(await collect(adapter.fetchRows(DETROIT.source, rowQueryFor(DETROIT, [{ column: "ticket_id", value }]))), value).toEqual([]);
    }
    // The layer document is kept, so no request at all was made.
    expect(replay.requests).toHaveLength(before);
  });

  it("refuses a condition on a date column as invalid-query and one on a column the layer lacks as schema-drift, before any query", async () => {
    const { replay, adapter } = adapterFor([layerDoc()]);
    const date = await rejection(collect(adapter.fetchRows(DETROIT.source, rowQueryFor(DETROIT, [{ column: "ticket_issued_date", value: "2005-01-20" }]))));
    expect(date).toMatchObject({ code: "invalid-query", columns: ["ticket_issued_date"], attempts: 0 });
    const missing = await rejection(collect(adapter.fetchRows(DETROIT.source, { columns: ["no_such_field", "parcel_id"], blockedFields: [], where: [{ column: "no_such_field", value: "x" }] })));
    expect(missing).toMatchObject({ code: "schema-drift", columns: ["no_such_field"], attempts: 0 });
    expect(replay.requests).toHaveLength(1);
  });

  it("writes 1=1 for no conditions, and renders conditions and plans as the dialect parser reads them", () => {
    expect(arcgisConditions([], types)).toEqual({ kind: "where", where: "1=1" });
    expect(arcgisConditions([{ column: "latitude", value: "-42.5" }], types)).toEqual({ kind: "where", where: "latitude = -42.5" });
    expect(arcgisConditions([{ column: "ticket_issued_time", value: "10:30:00" }], types)).toEqual({ kind: "unsupported-type", columns: ["ticket_issued_time"] });
    const plan = { op: "or" as const, nodes: [{ op: "and" as const, nodes: [{ op: "eq" as const, column: "ticket_id", value: "12" }, { op: "prefix" as const, column: "address", value: "O'HARA" }] }, { op: "eq" as const, column: "parcel_id", value: "A-1" }] };
    const where = renderArcgisPlan(plan, types);
    expect(where).toBe("((ticket_id = 12 AND UPPER(address) LIKE 'O''HARA%') OR UPPER(parcel_id) = 'A-1')");
    expect(parseArcgisPlan(where, types)).toEqual({ ok: true, value: plan });
  });
});

describe("the ArcGIS adapter's other rules", () => {
  it("refuses a query that names a blocked field, and a source block of another form, before any request", async () => {
    const { replay, adapter } = adapterFor([]);
    const blocked = await rejection(collect(adapter.fetchRows(DETROIT.source, { ...rowsQuery(), columns: ["neighborhood", "parcel_id", "Property_Owner_Name"] })));
    expect(blocked).toMatchObject({ code: "invalid-query", columns: ["Property_Owner_Name"], attempts: 0 });
    const search = await rejection(adapter.searchAddresses(DETROIT.source, { ...searchQueryFor(DETROIT, "260 Schweitzer", 5), address: "inspector_name" }));
    expect(search).toMatchObject({ code: "invalid-query", columns: ["inspector_name"] });
    const ckan: Source = { portal: "ckan", baseUrl: "https://data.boston.gov", resourceId: "800a2663-1d6a-46e7-9356-bedb70f5332c", landingUrl: "https://data.boston.gov/" };
    expect(await rejection(adapter.listColumns(ckan))).toMatchObject({ code: "invalid-query", portal: "arcgis" });
    expect(replay.requests).toEqual([]);
  });

  it("makes no request for search text that cleans to nothing", async () => {
    const { replay, adapter } = adapterFor([]);
    expect(await adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, " %_% ", 5))).toEqual([]);
    expect(replay.requests).toEqual([]);
  });

  it("reports a search column missing from the layer's fields as schema-drift before the query", async () => {
    const { replay, adapter } = adapterFor([withLayer(layerDoc(), (b) => ({ ...b, fields: (b.fields as Array<{ name: string }>).filter((f) => f.name !== "address") }))]);
    expect(await rejection(adapter.searchAddresses(DETROIT.source, searchQueryFor(DETROIT, "260 Schweitzer", 5)))).toMatchObject({ code: "schema-drift", columns: ["address"], attempts: 0 });
    expect(replay.requests).toHaveLength(1);
  });
});

describe("the ArcGIS adapter, with the fake ArcGIS portal", () => {
  const TABLE: LogicalTable = {
    timezone: TIMEZONE,
    columns: [
      { name: "rec_id", kind: "text" },
      { name: "place_id", kind: "text" },
      { name: "house", kind: "number", integer: true },
      { name: "street", kind: "text" },
      { name: "event_date", kind: "date" },
      { name: "day_only", kind: "date", arcgisDate: "esriFieldTypeDateOnly" },
    ],
    rows: Array.from({ length: 7 }, (_, i) => ({
      rec_id: `R${i + 1}`,
      place_id: i % 2 === 0 ? "P1" : "P2",
      house: 260 + (i % 2),
      street: i % 2 === 0 ? "SCHWEITZER PL" : "O'HARA'S WAY",
      event_date: `2026-11-1${i}T19:25:05`,
      day_only: `2026-11-1${i}T00:00:00`,
    })),
  };

  it("passes a date (esriFieldTypeDate, milliseconds in UTC, V39) through unchanged; shown with the fake portal because the Detroit mapping requests no esriFieldTypeDate column", async () => {
    const fake = fakeArcgis({ table: TABLE, maxRecordCount: 2 });
    const adapter = createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);
    const pages = await collect(adapter.fetchRows(fake.source, { columns: ["day_only", "event_date", "place_id", "rec_id"], blockedFields: [], where: [{ column: "place_id", value: "P1" }], pageSize: 5 }));
    expect(pages.map((p) => p.length)).toEqual([2, 2]);
    const dateColumn = TABLE.columns[4] as LogicalTable["columns"][number];
    pages.flat().forEach((row) => {
      const source = TABLE.rows.find((r) => r.rec_id === row.rec_id);
      expect(row.event_date).toBe(encodeArcgis(dateColumn, source?.event_date ?? null, TIMEZONE));
      expect(typeof row.event_date).toBe("number");
      expect(row.day_only).toBe(String(source?.day_only).slice(0, 10));
    });
    expect(fake.violations).toEqual([]);
  });

  it("searches a house number and a street prefix and returns distinct place columns, at most limit of them", async () => {
    const fake = fakeArcgis({ table: TABLE });
    const adapter = createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);
    const query = { text: "260 schweitzer", limit: 5, columns: ["house", "place_id", "street"], blockedFields: [], address: { join: ["house", "street"], separator: " " } };
    expect(await adapter.searchAddresses(fake.source, query)).toEqual([{ house: 260, place_id: "P1", street: "SCHWEITZER PL" }]);
    expect(await adapter.searchAddresses(fake.source, { ...query, text: "o'hara", address: "street" })).toEqual([{ house: 261, place_id: "P2", street: "O'HARA'S WAY" }]);
    expect(await adapter.searchAddresses(fake.source, { ...query, text: "s", limit: 1, columns: ["place_id", "street"], address: "street" })).toEqual([{ place_id: "P1", street: "SCHWEITZER PL" }]);
  });

  it("cuts the hits to limit when a layer without pagination ignores resultRecordCount (V33)", async () => {
    const fake = fakeArcgis({ table: TABLE, supportsPagination: false });
    const adapter = createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);
    const hits = await adapter.searchAddresses(fake.source, { text: "R", limit: 3, columns: ["rec_id"], blockedFields: [], address: "rec_id" });
    expect(hits.map((h) => h.rec_id)).toEqual(["R1", "R2", "R3"]);
  });
});

describe("statesUtc", () => {
  it("accepts null and exactly the form read from Detroit, and refuses a missing key and any other value", () => {
    expect(statesUtc({ dateFieldsTimeReference: null })).toBe(true);
    expect(statesUtc({ dateFieldsTimeReference: { timeZone: "UTC", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: false } })).toBe(true);
    expect(statesUtc({ dateFieldsTimeReference: { respectsDaylightSaving: false, timeZoneIANA: "Etc/UTC", timeZone: "UTC" } })).toBe(true);
    for (const reference of [undefined, "UTC", 0, [], {}, { timeZone: "UTC" }, { timeZone: "utc", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: false }, { timeZone: "UTC", timeZoneIANA: "UTC", respectsDaylightSaving: false }, { timeZone: "UTC", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: "false" }]) {
      expect(statesUtc({ dateFieldsTimeReference: reference }), JSON.stringify(reference)).toBe(false);
    }
    expect(statesUtc({})).toBe(false);
  });
});
