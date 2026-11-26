import { parseSourceDate } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import {
  DETROIT_UTC_TIME_REFERENCE,
  encodeArcgis,
  encodeCkan,
  encodeSocrata,
  FAKE_SOURCES,
  fakeArcgis,
  fakeCkan,
  fakeSocrata,
  socrataRowId,
  wallTimeToUtc,
  type LogicalColumn,
  type LogicalTable,
} from "./fake-portals";

const TABLE: LogicalTable = {
  timezone: "America/New_York",
  columns: [
    { name: "place_id", kind: "text" },
    { name: "house", kind: "text" },
    { name: "street", kind: "text", label: "Street name" },
    { name: "units", kind: "number", integer: true },
    { name: "score", kind: "number" },
    { name: "event_date", kind: "date" },
    { name: "day_only", kind: "date", arcgisDate: "esriFieldTypeDateOnly" },
    { name: "owner_name", kind: "text" },
  ],
  rows: [
    { place_id: "P1", house: "413", street: "CENTRAL PARK WEST", units: 12, score: 1.5, event_date: "2026-11-19T14:25:05", day_only: "2026-11-19T09:00:00", owner_name: "Pat Example" },
    { place_id: "P1", house: "413", street: "Central Park West", units: null, score: null, event_date: null, day_only: null, owner_name: null },
    { place_id: "P2", house: "37-12", street: "82 STREET", units: 3, score: 20, event_date: "2025-01-02T09:30:00", day_only: "2025-01-02T10:00:00", owner_name: "Lee Sample" },
    { place_id: "P1", house: "413", street: "CENTRAL PARK WEST", units: 7, score: 0, event_date: "2024-06-30T17:59:59", day_only: "2024-06-30T12:00:00", owner_name: "Pat Example" },
    { place_id: "P3", house: "1", street: "O'HARA'S WAY", units: 0, score: -2.25, event_date: "2020-02-29T10:00:00", day_only: "2020-02-29T10:00:00", owner_name: null },
  ],
};

const get = async (fetch: typeof globalThis.fetch, url: string, init?: RequestInit) => {
  const response = await fetch(url, init);
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: response.status, headers: response.headers, body: body as any };
};

const SOCRATA = `https://${FAKE_SOURCES.socrata.domain}`;
const rowsUrl = (params: Record<string, string>): string => `${SOCRATA}/resource/${FAKE_SOURCES.socrata.id}.json?${new URLSearchParams(params)}`;

describe("encodings", () => {
  it("turns a wall-clock time in the city time zone into milliseconds in UTC", () => {
    expect(wallTimeToUtc("2026-11-19T14:25:05", "America/New_York")).toBe(Date.UTC(2026, 10, 19, 19, 25, 5));
    expect(wallTimeToUtc("2024-06-30T17:59:59", "America/New_York")).toBe(Date.UTC(2024, 5, 30, 21, 59, 59));
    expect(wallTimeToUtc("2026-11-19T09:00:00", "Pacific/Kiritimati")).toBe(Date.UTC(2026, 10, 18, 19, 0, 0));
  });

  it("gives one date for the Socrata and ArcGIS encodings of a date, read by kit-core in the city time zone", () => {
    const date: LogicalColumn = { name: "d", kind: "date" };
    const dateOnly: LogicalColumn = { name: "d", kind: "date", arcgisDate: "esriFieldTypeDateOnly" };
    for (const tz of ["America/New_York", "Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"]) {
      for (const wall of ["2026-11-19T09:00:00", "2026-03-08T17:59:59", "2024-02-29T12:30:00"]) {
        const day = wall.slice(0, 10);
        const encodings = [encodeSocrata(date, wall), encodeArcgis(date, wall, tz), encodeArcgis(dateOnly, wall, tz)];
        for (const e of encodings) expect(parseSourceDate(String(e), tz), `${tz} ${String(e)}`).toEqual({ ok: true, date: day });
      }
    }
  });

  it("writes CKAN dates in the two forms read live from Boston (V32, decision 19), which kit-core reads back to the same local date (decision 20)", () => {
    const wallForm: LogicalColumn = { name: "d", kind: "date" };
    const utcForm: LogicalColumn = { name: "d", kind: "date", ckanDate: "utc" };
    expect(encodeCkan(wallForm, "2026-11-19T14:25:05", "America/New_York")).toBe("2026-11-19 14:25:05");
    expect(encodeCkan(utcForm, "2026-11-19T14:25:05", "America/New_York")).toBe("2026-11-19 19:25:05+00");
    expect(encodeCkan(utcForm, "2026-11-19T09:00:00", "Pacific/Kiritimati")).toBe("2026-11-18 19:00:00+00");
    for (const tz of ["America/New_York", "Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"]) {
      for (const wall of ["2026-11-19T09:00:00", "2026-03-08T17:59:59", "2024-02-29T12:30:00"]) {
        const utc = String(encodeCkan(utcForm, wall, tz));
        expect(Date.parse(`${utc.slice(0, 10)}T${utc.slice(11, 19)}Z`)).toBe(wallTimeToUtc(wall, tz));
        for (const e of [encodeCkan(wallForm, wall, tz), utc]) expect(parseSourceDate(String(e), tz), `${tz} ${String(e)}`).toEqual({ ok: true, date: wall.slice(0, 10) });
      }
    }
    expect(encodeCkan(wallForm, null, "UTC")).toBeNull();
  });
});

describe("the fake Socrata portal", () => {
  it("lists columns with their most common values, blocked ones too (V12)", async () => {
    const fake = fakeSocrata({ table: TABLE });
    const { body } = await get(fake.fetch, `${SOCRATA}/api/views/${FAKE_SOURCES.socrata.id}/columns.json`);
    expect(body.map((c: any) => [c.fieldName, c.name, c.dataTypeName])).toEqual([
      ["place_id", "place_id", "text"],
      ["house", "house", "text"],
      ["street", "Street name", "text"],
      ["units", "units", "number"],
      ["score", "score", "number"],
      ["event_date", "event_date", "calendar_date"],
      ["day_only", "day_only", "calendar_date"],
      ["owner_name", "owner_name", "text"],
    ]);
    expect(body[7].cachedContents.top).toEqual([
      { item: "Pat Example", count: 2 },
      { item: "Lee Sample", count: 1 },
    ]);
  });

  it("gives rowsUpdatedAt, owner and tableAuthor in the view document, and a count", async () => {
    const fake = fakeSocrata({ table: TABLE });
    const view = await get(fake.fetch, `${SOCRATA}/api/views/${FAKE_SOURCES.socrata.id}.json`);
    expect(view.body.rowsUpdatedAt).toBe(Date.UTC(2026, 10, 23, 23, 0, 1) / 1_000);
    expect(Object.keys(view.body)).toEqual(expect.arrayContaining(["owner", "tableAuthor", "columns"]));
    expect((await get(fake.fetch, rowsUrl({ $select: "count(*) AS n" }))).body).toEqual([{ n: "5" }]);
  });

  it("sends every value as text, leaves empty values out, orders by :id and carries Last-Modified", async () => {
    const fake = fakeSocrata({ table: TABLE });
    const page = (offset: number) => get(fake.fetch, rowsUrl({ $select: "place_id,units,score,event_date,:id", $where: "place_id = 'P1'", $order: ":id", $limit: "2", $offset: String(offset) }));
    const first = await page(0);
    expect(first.headers.get("last-modified")).toBe("Mon, 23 Nov 2026 23:00:01 GMT");
    expect(first.body).toEqual([
      { place_id: "P1", units: "12", score: "1.5", event_date: "2026-11-19T14:25:05.000", ":id": socrataRowId(1) },
      { place_id: "P1", ":id": socrataRowId(2) },
    ]);
    expect((await page(2)).body).toEqual([{ place_id: "P1", units: "7", score: "0", event_date: "2024-06-30T17:59:59.000", ":id": socrataRowId(4) }]);
    expect(fake.violations).toEqual([]);
  });

  it("compares a quoted value on a number column as a number (V19), and text with case (V13)", async () => {
    const fake = fakeSocrata({ table: TABLE });
    expect((await get(fake.fetch, rowsUrl({ $select: "units", $where: "units = '12'", $order: ":id" }))).body).toEqual([{ units: "12" }]);
    expect((await get(fake.fetch, rowsUrl({ $select: "street", $where: "street = 'central park west'", $order: ":id" }))).body).toEqual([]);
  });

  it("answers a search with distinct combinations, ordered by them", async () => {
    const fake = fakeSocrata({ table: TABLE });
    const where = "(upper(house) = '413' AND starts_with(upper(street), 'CENTRAL'))";
    const { body } = await get(fake.fetch, rowsUrl({ $select: "house,street", $where: where, $group: "house,street", $order: "house,street", $limit: "10" }));
    expect(body).toEqual([
      { house: "413", street: "CENTRAL PARK WEST" },
      { house: "413", street: "Central Park West" },
    ]);
    expect(fake.requests.map((r) => r.kind)).toEqual(["socrata:search"]);
  });

  it("answers an unknown column with HTTP 400 query.soql.no-such-column (V17), and an unknown dataset with 404", async () => {
    const fake = fakeSocrata({ table: TABLE });
    const drift = await get(fake.fetch, rowsUrl({ $select: "place_id,no_such_column", $order: ":id" }));
    expect(drift).toMatchObject({ status: 400, body: { errorCode: "query.soql.no-such-column", data: { column: "no_such_column" } } });
    expect((await get(fake.fetch, `${SOCRATA}/resource/zzzz-zzzz.json?$select=a`)).body).toMatchObject({ code: "dataset.missing", error: true });
    expect(fake.violations).toEqual([]);
  });

  it("records violations: $q, a missing $select, a page above the cap, a $where it cannot parse and a token parameter", async () => {
    const fake = fakeSocrata({ table: TABLE, pageCap: 3, failTest: false });
    expect((await get(fake.fetch, rowsUrl({ $select: "place_id", $q: "Pat", $order: ":id", $limit: "2" }))).status).toBe(200);
    const all = await get(fake.fetch, rowsUrl({ $order: ":id", $limit: "2" }));
    expect(all.body[0]).toHaveProperty("owner_name", "Pat Example");
    expect((await get(fake.fetch, rowsUrl({ $select: "place_id", $order: ":id", $limit: "4" }))).status).toBe(400);
    expect((await get(fake.fetch, rowsUrl({ $select: "place_id", $order: ":id", $limit: "2", $where: "place_id = 'P1' OR 1=1" }))).status).toBe(400);
    await get(fake.fetch, `${rowsUrl({ $select: "place_id", $order: ":id", $limit: "2" })}&%24%24app_token=x`);
    expect(fake.violations).toEqual([
      expect.stringContaining("uses $q"),
      expect.stringContaining("$select is missing"),
      expect.stringContaining("more than the page cap of 3"),
      expect.stringContaining("$where does not parse"),
      expect.stringContaining("token parameter $$app_token"),
    ]);
  });

  it("changes its version with its table, and can leave out Last-Modified", async () => {
    const fake = fakeSocrata({
      table: TABLE,
      beforeRequest: (r, t) => {
        if (r.n === 2) t.insert({ place_id: "P9" });
      },
      omitLastModified: (r) => r.n === 3,
    });
    const url = rowsUrl({ $select: "place_id", $order: ":id", $limit: "1" });
    const a = await get(fake.fetch, url);
    const b = await get(fake.fetch, url);
    const c = await get(fake.fetch, url);
    expect(a.headers.get("last-modified")).toBe("Mon, 23 Nov 2026 23:00:01 GMT");
    expect(b.headers.get("last-modified")).toBe("Mon, 23 Nov 2026 23:00:02 GMT");
    expect(c.headers.get("last-modified")).toBeNull();
    expect(fake.table.version).toBe(2);
  });

  it("injects statuses with Retry-After, malformed bodies, shifted pages and repeated rows", async () => {
    const fake = fakeSocrata({
      table: TABLE,
      inject: (r) => (r.n === 1 ? { status: 429, headers: { "retry-after": "3" } } : r.n === 2 ? { malformed: true } : r.n === 3 ? { shift: -1 } : r.n === 4 ? { repeatInPage: true } : undefined),
    });
    const url = rowsUrl({ $select: ":id", $order: ":id", $limit: "2", $offset: "2" });
    const throttled = await get(fake.fetch, url);
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBe("3");
    expect((await get(fake.fetch, url)).body).toMatch(/^<html>/);
    expect((await get(fake.fetch, url)).body).toEqual([{ ":id": socrataRowId(2) }, { ":id": socrataRowId(3) }]);
    expect((await get(fake.fetch, url)).body).toEqual([{ ":id": socrataRowId(3) }, { ":id": socrataRowId(4) }, { ":id": socrataRowId(3) }]);
  });

  it("records the app token header", async () => {
    const fake = fakeSocrata({ table: TABLE });
    await get(fake.fetch, rowsUrl({ $select: "place_id", $order: ":id" }), { headers: { "X-App-Token": "tok" } });
    expect(fake.requests[0]?.token).toBe("tok");
  });
});

const CKAN = `${FAKE_SOURCES.ckan.baseUrl}/api/3/action`;
const ckanUrl = (action: string, params: Record<string, string>): string => `${CKAN}/${action}?${new URLSearchParams(params)}`;
const RID = FAKE_SOURCES.ckan.resourceId;

describe("the fake CKAN portal", () => {
  it("lists fields with _id and _full_text, and data dictionary labels", async () => {
    const fake = fakeCkan({ table: TABLE });
    const { body } = await get(fake.fetch, ckanUrl("datastore_search", { resource_id: RID, limit: "0" }));
    expect(body.success).toBe(true);
    expect(body.result.records).toEqual([]);
    expect(body.result.fields.map((f: any) => f.id)).toEqual(["_id", "place_id", "house", "street", "units", "score", "event_date", "day_only", "owner_name", "_full_text"]);
    expect(body.result.fields.find((f: any) => f.id === "street")).toEqual({ id: "street", type: "text", info: { label: "Street name", notes: "" } });
    expect(body.result.fields.find((f: any) => f.id === "units").type).toBe("int");
    expect(body.result.fields.find((f: any) => f.id === "score").type).toBe("numeric");
    expect(body.result.fields.find((f: any) => f.id === "event_date").type).toBe("timestamp");
    expect(body.result).toMatchObject({ total: 5, total_was_estimated: false, limit: 0 });
  });

  it("sends typed JSON with null, sorted by _id, filtered, and without a total when asked", async () => {
    const fake = fakeCkan({ table: TABLE });
    const { body } = await get(
      fake.fetch,
      ckanUrl("datastore_search", { resource_id: RID, fields: "place_id,units,score,event_date,_id", filters: JSON.stringify({ place_id: "P1" }), sort: "_id", limit: "2", offset: "0", include_total: "false" }),
    );
    expect(body.result.records).toEqual([
      { place_id: "P1", units: 12, score: 1.5, event_date: "2026-11-19 14:25:05", _id: 1 },
      { place_id: "P1", units: null, score: null, event_date: null, _id: 2 },
    ]);
    expect(body.result.limit).toBe(2);
    expect(body.result).not.toHaveProperty("total");
    expect(fake.violations).toEqual([]);
  });

  it("cuts a limit above rows_max and reports the limit it applied (V30), and can report an estimate", async () => {
    const fake = fakeCkan({ table: TABLE, rowsMax: 3, totalWasEstimated: true });
    const { body } = await get(fake.fetch, ckanUrl("datastore_search", { resource_id: RID, fields: "_id", sort: "_id", limit: "10" }));
    expect(body.result.limit).toBe(3);
    expect(body.result.records).toHaveLength(3);
    expect(body.result.total_was_estimated).toBe(true);
  });

  it("gives last_modified without a zone, which changes with the table, or null", async () => {
    const fake = fakeCkan({ table: TABLE, beforeRequest: (r, t) => (r.n === 2 ? t.remove(1) : undefined) });
    const a = await get(fake.fetch, ckanUrl("resource_show", { id: RID }));
    const b = await get(fake.fetch, ckanUrl("resource_show", { id: RID }));
    expect(a.body.result.last_modified).toBe("2026-11-23T23:00:01.000000");
    expect(b.body.result.last_modified).toBe("2026-11-23T23:00:02.000000");
    expect(Object.keys(a.body.result)).toEqual(expect.arrayContaining(["description", "url", "datastore_active", "metadata_modified"]));
    const none = fakeCkan({ table: TABLE, noLastModified: true });
    expect((await get(none.fetch, ckanUrl("resource_show", { id: RID }))).body.result.last_modified).toBeNull();
  });

  it("answers SQL search with distinct records", async () => {
    const fake = fakeCkan({ table: TABLE });
    const sql = `SELECT DISTINCT "house", "street" FROM "${RID}" WHERE (upper("house") = '413' AND upper("street") LIKE 'CENTRAL%') ORDER BY "house", "street" LIMIT 1`;
    const { body } = await get(fake.fetch, ckanUrl("datastore_search_sql", { sql }));
    expect(body.result.records).toEqual([{ house: "413", street: "CENTRAL PARK WEST" }]);
    expect(fake.violations).toEqual([]);
  });

  it("answers errors as CKAN does: 409 for an unknown field and for SQL with a backslash before a quote, 404 for an unknown resource (V31)", async () => {
    const fake = fakeCkan({ table: TABLE, failTest: false });
    const drift = await get(fake.fetch, ckanUrl("datastore_search", { resource_id: RID, fields: "no_such_field", sort: "_id", limit: "1" }));
    expect(drift).toMatchObject({ status: 409, body: { success: false, error: { fields: ['invalid value "no_such_field"'], __type: "Validation Error" } } });
    const backslash = await get(fake.fetch, ckanUrl("datastore_search_sql", { sql: `SELECT DISTINCT "house" FROM "${RID}" WHERE upper("house") = 'A\\' ORDER BY "house" LIMIT 1` }));
    expect(backslash).toMatchObject({ status: 409, body: { error: { query: ["Query is not a single statement."] } } });
    const missing = await get(fake.fetch, ckanUrl("datastore_search", { resource_id: "00000000-0000-0000-0000-000000000000", limit: "0" }));
    expect(missing).toMatchObject({ status: 404, body: { success: false, error: { __type: "Not Found Error" } } });
    expect(fake.violations).toEqual([expect.stringContaining("backslash before a quote")]);
  });

  it("records q and full_text as violations (C19)", async () => {
    const fake = fakeCkan({ table: TABLE, failTest: false });
    await get(fake.fetch, ckanUrl("datastore_search", { resource_id: RID, q: "Pat", limit: "0" }));
    await get(fake.fetch, ckanUrl("datastore_search", { resource_id: RID, full_text: "Pat", limit: "0" }));
    expect(fake.violations).toEqual([expect.stringContaining("uses q"), expect.stringContaining("uses full_text")]);
  });
});

const LAYER = `${FAKE_SOURCES.arcgis.serviceUrl}/${FAKE_SOURCES.arcgis.layerId}`;
const queryUrl = (params: Record<string, string>): string => `${LAYER}/query?${new URLSearchParams({ f: "json", ...params })}`;

describe("the fake ArcGIS portal", () => {
  it("serves a layer document that states UTC in Detroit's form (V47), or leaves it out, or states another", async () => {
    const fake = fakeArcgis({ table: TABLE, maxRecordCount: 2 });
    const { body } = await get(fake.fetch, `${LAYER}?f=json`);
    expect(body).toMatchObject({ name: "Things", type: "Feature Layer", maxRecordCount: 2, objectIdField: "OBJECTID", editingInfo: { lastEditDate: Date.UTC(2026, 10, 23, 23, 0, 1) } });
    expect(body.dateFieldsTimeReference).toEqual(DETROIT_UTC_TIME_REFERENCE);
    expect(body.advancedQueryCapabilities).toMatchObject({ supportsPagination: true, supportsDistinct: true });
    expect(body.fields.slice(0, 2)).toEqual([
      { name: "OBJECTID", type: "esriFieldTypeOID", alias: "OBJECTID" },
      { name: "place_id", type: "esriFieldTypeString", alias: "place_id" },
    ]);
    expect(body.fields.map((f: any) => f.type)).toContain("esriFieldTypeDateOnly");
    const omitted = await get(fakeArcgis({ table: TABLE, timeReference: "omit" }).fetch, `${LAYER}?f=json`);
    expect(omitted.body).not.toHaveProperty("dateFieldsTimeReference");
    const other = await get(fakeArcgis({ table: TABLE, timeReference: { timeZone: "Eastern Standard Time", respectsDaylightSaving: true } }).fetch, `${LAYER}?f=json`);
    expect(other.body.dateFieldsTimeReference.timeZone).toBe("Eastern Standard Time");
  });

  it("sends strings, numbers, date-only text and milliseconds, caps pages at maxRecordCount and signals more with exceededTransferLimit (V39)", async () => {
    const fake = fakeArcgis({ table: TABLE, maxRecordCount: 2 });
    const page = (offset: number) =>
      get(fake.fetch, queryUrl({ where: "place_id = 'P1'", outFields: "place_id,units,event_date,day_only,OBJECTID", orderByFields: "OBJECTID ASC", resultOffset: String(offset), resultRecordCount: "5", returnGeometry: "false" }));
    const first = await page(0);
    expect(first.body.features).toEqual([
      { attributes: { place_id: "P1", units: 12, event_date: Date.UTC(2026, 10, 19, 19, 25, 5), day_only: "2026-11-19", OBJECTID: 1 } },
      { attributes: { place_id: "P1", units: null, event_date: null, day_only: null, OBJECTID: 2 } },
    ]);
    expect(first.body.exceededTransferLimit).toBe(true);
    const last = await page(2);
    expect(last.body.features.map((f: any) => f.attributes.OBJECTID)).toEqual([4]);
    expect(last.body).not.toHaveProperty("exceededTransferLimit");
    expect(fake.violations).toEqual([]);
  });

  it("compares a bare number on a number column, and counts rows", async () => {
    const fake = fakeArcgis({ table: TABLE });
    const rows = await get(fake.fetch, queryUrl({ where: "units = 12", outFields: "units", orderByFields: "OBJECTID ASC", returnGeometry: "false" }));
    expect(rows.body.features).toEqual([{ attributes: { units: 12 } }]);
    expect((await get(fake.fetch, queryUrl({ where: "1=1", returnCountOnly: "true" }))).body).toEqual({ count: 5 });
  });

  it("answers a distinct search", async () => {
    const fake = fakeArcgis({ table: TABLE });
    const { body } = await get(
      fake.fetch,
      queryUrl({ where: "UPPER(street) LIKE 'O''HARA%'", outFields: "house,street", returnDistinctValues: "true", orderByFields: "house,street", resultRecordCount: "10", returnGeometry: "false" }),
    );
    expect(body.features).toEqual([{ attributes: { house: "1", street: "O'HARA'S WAY" } }]);
  });

  it("answers errors with HTTP 200 and an error object (V40)", async () => {
    const fake = fakeArcgis({ table: TABLE });
    const fields = await get(fake.fetch, queryUrl({ where: "1=1", outFields: "no_such_field", orderByFields: "OBJECTID ASC", returnGeometry: "false" }));
    expect(fields).toMatchObject({ status: 200, body: { error: { code: 400, details: ["'outFields' parameter is invalid"] } } });
    const where = await get(fake.fetch, queryUrl({ where: "nope = 'x'", outFields: "units", orderByFields: "OBJECTID ASC", returnGeometry: "false" }));
    expect(where.body.error.details).toEqual(["'where' parameter is invalid"]);
    const layer = await get(fake.fetch, `${FAKE_SOURCES.arcgis.serviceUrl}/9?f=json`);
    expect(layer).toMatchObject({ status: 200, body: { error: { code: 400 } } });
    expect(layer.body.error.details[0]).toContain("was not found");
  });

  it("records violations: geometry, a missing f=json, outFields=*, paging a layer without pagination", async () => {
    const fake = fakeArcgis({ table: TABLE, supportsPagination: false, maxRecordCount: 2, failTest: false });
    const geometry = await get(fake.fetch, queryUrl({ where: "1=1", outFields: "units", orderByFields: "OBJECTID ASC" }));
    expect(geometry.body.features[0]).toHaveProperty("geometry");
    expect((await get(fake.fetch, `${LAYER}/query?where=1%3D1&outFields=units`)).body).toMatch(/^<html>/);
    await get(fake.fetch, queryUrl({ where: "1=1", outFields: "*", orderByFields: "OBJECTID ASC", returnGeometry: "false" }));
    const paged = await get(fake.fetch, queryUrl({ where: "1=1", outFields: "OBJECTID", orderByFields: "OBJECTID ASC", resultOffset: "2", resultRecordCount: "2", returnGeometry: "false" }));
    expect(paged.body.features.map((f: any) => f.attributes.OBJECTID)).toEqual([1, 2]);
    expect(fake.violations).toEqual([
      expect.stringContaining("returnGeometry is not false"),
      expect.stringContaining("f=json"),
      expect.stringContaining("outFields=*"),
      expect.stringContaining("does not support pagination"),
    ]);
  });

  it("changes lastEditDate with its table", async () => {
    const fake = fakeArcgis({ table: TABLE, beforeRequest: (r, t) => (r.n === 2 ? t.update(1, { units: 99 }) : undefined) });
    const a = await get(fake.fetch, `${LAYER}?f=json`);
    const b = await get(fake.fetch, `${LAYER}?f=json`);
    expect(b.body.editingInfo.lastEditDate - a.body.editingInfo.lastEditDate).toBe(1_000);
  });
});
