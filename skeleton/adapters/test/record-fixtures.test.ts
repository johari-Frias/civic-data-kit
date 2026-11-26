import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isColumnListEntry, main, PlanEntrySchema, recordPlan, reduceBody, requestKind, type ColumnListEntry, type Plan, type PlanEntry } from "../scripts/record-fixtures";
import { createAdapters, type Adapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import type { AdapterContext, PortalAdapter, RowQuery, SearchQuery, Source } from "../src/types";
import { fakeFetch, FixtureSchema, loadFixtures } from "./fake-fetch";
import { FAKE_SOURCES, fakeArcgis, fakeCkan, fakeSocrata, type FakePortal, type LogicalTable } from "./fake-portals";

const TABLE: LogicalTable = {
  timezone: "America/New_York",
  columns: [
    { name: "rec_id", kind: "text" },
    { name: "place_id", kind: "text" },
    { name: "house", kind: "text" },
    { name: "street", kind: "text", label: "Street name" },
    { name: "descr", kind: "text" },
    { name: "event_date", kind: "date" },
    { name: "boro", kind: "text" },
    { name: "owner_name", kind: "text" },
  ],
  rows: [
    { rec_id: "R1", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", descr: "Peeling paint", event_date: "2026-11-19T14:25:05", boro: "MANHATTAN", owner_name: "Robin Novak" },
    { rec_id: "R2", place_id: "P1", house: "413", street: "CENTRAL PARK WEST", descr: "No heat", event_date: "2026-10-01T09:00:00", boro: "MANHATTAN", owner_name: "Robin Novak" },
    { rec_id: "R3", place_id: "P2", house: "12", street: "MAIN ST", descr: "Leak at ceiling", event_date: "2025-01-02T10:00:00", boro: "QUEENS", owner_name: "Sam Tanaka" },
  ],
};
const VALUES = ["CENTRAL", "Peeling", "No heat", "Leak", "MANHATTAN", "QUEENS", "Robin", "Novak", "Tanaka", "R1", "MAIN"];

const MAPPING_PATH = "cities/testcity/things.mapping.json";
const MAPPING = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "violation",
  app: "lease-check",
  placeKind: "building",
  source: FAKE_SOURCES.socrata,
  place: { idScheme: "pid", idField: "place_id" },
  fields: { sourceId: "rec_id", eventDate: "event_date", description: "descr", address: { join: ["house", "street"], separator: " " } },
  status: { open: [], closed: [], default: "other" },
  severity: { rule: "none" },
  blockedFields: ["owner_name"],
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};
const NOW = new Date("2026-11-24T06:00:00.000Z");

let root: string | undefined;
afterEach(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function makeRoot(mapping: unknown = MAPPING): string {
  root = mkdtempSync(join(tmpdir(), "cdk-record-"));
  mkdirSync(join(root, "cities", "testcity"), { recursive: true });
  writeFileSync(join(root, ...MAPPING_PATH.split("/")), JSON.stringify(mapping));
  mkdirSync(join(root, "skeleton", "adapters", "test", "fixtures"), { recursive: true });
  return root;
}

const fixturesDir = (r: string): string => join(r, "skeleton", "adapters", "test", "fixtures");
const readFixture = (r: string, file: string) => FixtureSchema.parse(JSON.parse(readFileSync(join(fixturesDir(r), ...file.split("/")), "utf8")));

/** One fetch that routes each request to the fake portal of its origin. */
function portals(table: LogicalTable = TABLE, failTest = true) {
  const fakes = { socrata: fakeSocrata({ table, failTest }), ckan: fakeCkan({ table, failTest }), arcgis: fakeArcgis({ table, failTest }) };
  const byOrigin = new Map<string, FakePortal>([
    ["https://data.example.org", fakes.socrata],
    ["https://ckan.example.org", fakes.ckan],
    ["https://services.example.org", fakes.arcgis],
  ]);
  const fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const fake = byOrigin.get(url.origin);
    if (fake === undefined) throw new Error(`no fake portal at ${url.origin}`);
    return fake.fetch(url.href, init);
  }) as typeof globalThis.fetch;
  return { fakes, fetch };
}

type Leak = "blocked-column" | "extra-column" | "token" | "unknown-endpoint" | "not-portal-error" | "invalid-query";

/**
 * Small scripted adapters for the recorder tests: each operation makes the requests design.md lists for its portal,
 * in one page, and throws a PortalError for a status from 400 up. They stand in for the adapters of tasks 6 to 8.
 */
function scriptedAdapters(leak?: Leak) {
  return (context: AdapterContext): Adapters => {
    const fetch = context.fetch as typeof globalThis.fetch;
    const get = async (url: string): Promise<unknown> => {
      const target = leak === "token" ? `${url}&%24%24app_token=SECRET-TOKEN` : url;
      let response: Response;
      try {
        response = await fetch(target, { method: "GET" });
      } catch {
        // As getJson does: a fetch that rejects is unreachable.
        throw new PortalError({ code: "unreachable", portal: "socrata", endpoint: url, attempts: 1 });
      }
      const text = await response.text();
      if (response.status >= 400) throw new PortalError({ code: response.status === 404 ? "not-found" : "rejected-query", portal: "socrata", endpoint: url, status: response.status, attempts: 1 });
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new PortalError({ code: "malformed", portal: "socrata", endpoint: url, status: response.status, attempts: 1 });
      }
    };
    const columnsFor = (q: RowQuery): string[] => (leak === "blocked-column" ? [...q.columns, "owner_name"] : leak === "extra-column" ? [...q.columns, "boro"] : q.columns);
    const params = (p: Record<string, string>): string => new URLSearchParams(p).toString();
    const adapterFor = (source: Source): PortalAdapter => {
      const before = async (): Promise<void> => {
        if (leak === "unknown-endpoint") await get("https://data.example.org/other/things.json?x=1");
        if (leak === "not-portal-error") throw new TypeError("a bug");
        if (leak === "invalid-query") throw new PortalError({ code: "invalid-query", portal: source.portal, endpoint: "https://data.example.org/resource/abcd-1234.json", attempts: 0, detail: "columns[0] is a blocked field" });
      };
      if (source.portal === "socrata") {
        const base = `https://${source.domain}`;
        return {
          async listColumns() {
            await before();
            await get(`${base}/api/views/${source.id}/columns.json?${params({})}`);
            return [];
          },
          async getDatasetMeta() {
            await before();
            await get(`${base}/api/views/${source.id}.json?${params({})}`);
            await get(`${base}/resource/${source.id}.json?${params({ $select: "count(*) AS n" })}`);
            return {};
          },
          async *fetchRows(_s, q) {
            await before();
            const where = q.where.map((e) => `${e.column} = '${e.value.replaceAll("'", "''")}'`).join(" AND ");
            yield (await get(`${base}/resource/${source.id}.json?${params({ $select: `${columnsFor(q).join(",")},:id`, ...(where === "" ? {} : { $where: where }), $order: ":id", $limit: String(q.pageSize ?? 1_000), $offset: "0" })}`)) as [];
          },
          async searchAddresses(_s, q: SearchQuery) {
            await before();
            const cols = q.columns.join(",");
            await get(`${base}/resource/${source.id}.json?${params({ $select: cols, $where: "starts_with(upper(street), 'CENTRAL')", $group: cols, $order: cols, $limit: String(q.limit) })}`);
            return [];
          },
        };
      }
      if (source.portal === "ckan") {
        const base = `${source.baseUrl}/api/3/action`;
        return {
          async listColumns() {
            await before();
            await get(`${base}/datastore_search?${params({ resource_id: source.resourceId, limit: "0" })}`);
            return [];
          },
          async getDatasetMeta() {
            await before();
            await get(`${base}/resource_show?${params({ id: source.resourceId })}`);
            await get(`${base}/datastore_search?${params({ resource_id: source.resourceId, limit: "0", fields: "_id" })}`);
            return {};
          },
          async *fetchRows(_s, q) {
            await before();
            const filters = Object.fromEntries(q.where.map((e) => [e.column, e.value]));
            const page = (await get(
              `${base}/datastore_search?${params({ resource_id: source.resourceId, fields: `${columnsFor(q).join(",")},_id`, ...(q.where.length === 0 ? {} : { filters: JSON.stringify(filters) }), sort: "_id", limit: String(q.pageSize ?? 1_000), offset: "0", include_total: "false" })}`,
            )) as { result: { records: [] } };
            yield page.result.records;
          },
          async searchAddresses(_s, q) {
            await before();
            const cols = q.columns.map((c) => `"${c}"`).join(", ");
            await get(`${base}/datastore_search_sql?${params({ sql: `SELECT DISTINCT ${cols} FROM "${source.resourceId}" WHERE upper("street") LIKE 'CENTRAL%' ORDER BY ${cols} LIMIT ${q.limit}` })}`);
            return [];
          },
        };
      }
      const layer = `${source.serviceUrl}/${source.layerId}`;
      return {
        async listColumns() {
          await before();
          await get(`${layer}?${params({ f: "json" })}`);
          return [];
        },
        async getDatasetMeta() {
          await before();
          await get(`${layer}?${params({ f: "json" })}`);
          await get(`${layer}/query?${params({ where: "1=1", returnCountOnly: "true", f: "json" })}`);
          return {};
        },
        async *fetchRows(_s, q) {
          await before();
          await get(`${layer}?${params({ f: "json" })}`);
          const where = q.where.length === 0 ? "1=1" : q.where.map((e) => `${e.column} = '${e.value.replaceAll("'", "''")}'`).join(" AND ");
          const page = (await get(
            `${layer}/query?${params({ where, outFields: `${columnsFor(q).join(",")},OBJECTID`, orderByFields: "OBJECTID ASC", resultOffset: "0", resultRecordCount: String(q.pageSize ?? 1_000), returnGeometry: "false", f: "json" })}`,
          )) as { features: [] };
          yield page.features;
        },
        async searchAddresses(_s, q) {
          await before();
          await get(`${layer}?${params({ f: "json" })}`);
          const cols = q.columns.join(",");
          await get(`${layer}/query?${params({ where: "UPPER(street) LIKE 'CENTRAL%'", outFields: cols, returnDistinctValues: "true", orderByFields: cols, resultRecordCount: String(q.limit), returnGeometry: "false", f: "json" })}`);
          return [];
        },
      };
    };
    return { for: adapterFor };
  };
}

async function record(entries: PlanEntry[], options: { leak?: Leak; fetch?: typeof globalThis.fetch; table?: LogicalTable; failTest?: boolean } = {}) {
  const r = root ?? makeRoot();
  const { fetch } = options.fetch === undefined ? portals(options.table, options.failTest ?? true) : { fetch: options.fetch };
  const lines: string[] = [];
  const outcomes = await recordPlan({ entries }, { root: r, fetch, createAdapters: scriptedAdapters(options.leak), now: () => NOW, print: (l) => lines.push(l) });
  return { root: r, outcomes, lines };
}

const entry = (e: Partial<PlanEntry> & Pick<PlanEntry, "name" | "operation">): PlanEntry => ({ mapping: MAPPING_PATH, ...e }) as PlanEntry;

describe("the recorder's reductions", () => {
  it("Socrata: keeps fieldName, name and dataTypeName of each column, and drops cachedContents", async () => {
    const { root: r, outcomes } = await record([entry({ name: "columns", operation: "listColumns" })]);
    expect(outcomes[0]).toMatchObject({ written: true, files: ["socrata/columns.1.json"], problems: [] });
    const f = readFixture(r, "socrata/columns.1.json");
    expect(f.response.body).toEqual(TABLE.columns.map((c) => ({ fieldName: c.name, name: c.label ?? c.name, dataTypeName: c.kind === "date" ? "calendar_date" : "text" })));
    expect(JSON.stringify(f)).not.toContain("Robin");
    expect(f.response.headers).toEqual({ "content-type": "application/json" });
  });

  it("Socrata: keeps only rowsUpdatedAt of the view, dropping owner and tableAuthor, and only n of the count", async () => {
    const { root: r } = await record([entry({ name: "meta", operation: "getDatasetMeta" })]);
    expect(readFixture(r, "socrata/meta.1.json").response.body).toEqual({ rowsUpdatedAt: Date.UTC(2026, 10, 23, 23, 0, 1) / 1_000 });
    const count = readFixture(r, "socrata/meta.2.json");
    expect(count.response.body).toEqual([{ n: "3" }]);
    expect(count.response.headers).toEqual({ "content-type": "application/json", "last-modified": "Mon, 23 Nov 2026 23:00:01 GMT" });
  });

  it("Socrata: keeps rows as received, with :id, and records the request URL, the mapping and the time", async () => {
    const { root: r, lines } = await record([entry({ name: "rows", operation: "fetchRows", where: [{ column: "place_id", value: "P1" }], pageSize: 2 })]);
    const f = readFixture(r, "socrata/rows.1.json");
    expect(f.response.body).toEqual([
      { descr: "Peeling paint", event_date: "2026-11-19T14:25:05.000", house: "413", place_id: "P1", rec_id: "R1", street: "CENTRAL PARK WEST", ":id": "row-000001" },
      { descr: "No heat", event_date: "2026-10-01T09:00:00.000", house: "413", place_id: "P1", rec_id: "R2", street: "CENTRAL PARK WEST", ":id": "row-000002" },
    ]);
    expect(f).toMatchObject({ recordedAt: NOW.toISOString(), mapping: MAPPING_PATH, request: { method: "GET" } });
    expect(new URL(f.request.url).searchParams.get("$select")).toBe("descr,event_date,house,place_id,rec_id,street,:id");
    expect(lines).toEqual(["socrata/rows.1.json HTTP 200, 2 rows", "rows: 1 request recorded, the operation ended without error"]);
  });

  it("Socrata: keeps a search response and an error body as received", async () => {
    const { root: r } = await record([
      entry({ name: "search", operation: "searchAddresses", text: "central", limit: 5 }),
      entry({ name: "drift", operation: "fetchRows", columns: ["place_id", "no_such_column"] }),
      entry({ name: "missing", operation: "listColumns", source: { ...FAKE_SOURCES.socrata, id: "zzzz-zzzz" } }),
    ]);
    expect(readFixture(r, "socrata/search.1.json").response.body).toEqual([{ house: "413", place_id: "P1", street: "CENTRAL PARK WEST" }]);
    expect(readFixture(r, "socrata/drift.1.json").response).toMatchObject({ status: 400, body: { errorCode: "query.soql.no-such-column", data: { column: "no_such_column" } } });
    expect(readFixture(r, "socrata/missing.1.json").response).toMatchObject({ status: 404, body: { code: "dataset.missing" } });
  });

  it("CKAN: keeps success, the fields' id, type and label, total, limit and total_was_estimated, and drops the rest", async () => {
    const { root: r } = await record([entry({ name: "columns", operation: "listColumns", source: FAKE_SOURCES.ckan })]);
    const body = readFixture(r, "ckan/columns.1.json").response.body as { success: boolean; result: Record<string, unknown> };
    expect(Object.keys(body)).toEqual(["success", "result"]);
    expect(Object.keys(body.result).sort()).toEqual(["fields", "limit", "records", "total", "total_was_estimated"]);
    expect((body.result.fields as unknown[])[4]).toEqual({ id: "street", type: "text", info: { label: "Street name" } });
  });

  it("CKAN: keeps only last_modified of resource_show, and records as received with _id", async () => {
    const { root: r, lines } = await record([
      entry({ name: "meta", operation: "getDatasetMeta", source: FAKE_SOURCES.ckan }),
      entry({ name: "rows", operation: "fetchRows", source: FAKE_SOURCES.ckan, where: [{ column: "place_id", value: "P2" }], pageSize: 2 }),
      entry({ name: "search", operation: "searchAddresses", source: FAKE_SOURCES.ckan, text: "central", limit: 5 }),
    ]);
    expect(readFixture(r, "ckan/meta.1.json").response.body).toEqual({ success: true, result: { last_modified: "2026-11-23T23:00:01.000000" } });
    expect(readFixture(r, "ckan/rows.1.json").response.body).toEqual({
      success: true,
      result: {
        limit: 2,
        fields: ["descr", "event_date", "house", "place_id", "rec_id", "street", "_id"].map((id) => ({ id, type: id === "_id" ? "int" : id === "event_date" ? "timestamp" : "text", ...(id === "street" ? { info: { label: "Street name" } } : {}) })),
        records: [{ descr: "Leak at ceiling", event_date: "2025-01-02 10:00:00", house: "12", place_id: "P2", rec_id: "R3", street: "MAIN ST", _id: 3 }],
      },
    });
    expect((readFixture(r, "ckan/search.1.json").response.body as { result: { records: unknown } }).result.records).toEqual([{ house: "413", place_id: "P1", street: "CENTRAL PARK WEST" }]);
    expect(lines).toContain("ckan/meta.2.json HTTP 200");
    expect(lines).toContain("ckan/rows.1.json HTTP 200, 1 row");
  });

  it("ArcGIS: keeps only the layer keys the adapter reads, with the UTC time reference, and query responses as received", async () => {
    const { root: r } = await record([
      entry({ name: "columns", operation: "listColumns", source: FAKE_SOURCES.arcgis }),
      entry({ name: "rows", operation: "fetchRows", source: FAKE_SOURCES.arcgis, where: [{ column: "place_id", value: "P1" }], pageSize: 1 }),
      entry({ name: "layer-9", operation: "listColumns", source: { ...FAKE_SOURCES.arcgis, layerId: 9 } }),
    ]);
    const layer = readFixture(r, "arcgis/columns.1.json").response.body as Record<string, unknown>;
    expect(Object.keys(layer).sort()).toEqual(["advancedQueryCapabilities", "dateFieldsTimeReference", "editingInfo", "fields", "maxRecordCount", "name", "objectIdField", "type"]);
    expect(layer.advancedQueryCapabilities).toEqual({ supportsPagination: true, supportsDistinct: true });
    expect(layer.dateFieldsTimeReference).toEqual({ timeZone: "UTC", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: false });
    expect((layer.fields as unknown[])[0]).toEqual({ name: "OBJECTID", type: "esriFieldTypeOID", alias: "OBJECTID" });
    const rows = readFixture(r, "arcgis/rows.2.json").response.body as { features: Array<{ attributes: Record<string, unknown> }>; exceededTransferLimit?: boolean };
    expect(rows.features[0]?.attributes).toMatchObject({ OBJECTID: 1, place_id: "P1", event_date: Date.UTC(2026, 10, 19, 19, 25, 5) });
    expect(rows.exceededTransferLimit).toBe(true);
    expect(readFixture(r, "arcgis/layer-9.1.json").response.body).toEqual({
      error: { code: 400, message: "The requested layer (layerId: 9) was not found.", details: ["The requested layer (layerId: 9) was not found."] },
    });
  });

  it("classifies requests by URL and refuses a body of the wrong shape", () => {
    expect(requestKind(new URL("https://x.org/api/views/abcd-1234/columns.json"))).toBe("socrata-columns");
    expect(requestKind(new URL("https://x.org/resource/abcd-1234.json?$select=count(*)%20AS%20n"))).toBe("socrata-count");
    expect(requestKind(new URL("https://x.org/ckan/api/3/action/datastore_search_sql?sql=x"))).toBe("ckan-records");
    expect(requestKind(new URL("https://x.org/arcgis/rest/services/a/FeatureServer/0/query"))).toBe("arcgis-query");
    expect(requestKind(new URL("https://x.org/arcgis/rest/services/a/MapServer/0"))).toBeUndefined();
    expect(() => reduceBody("socrata-columns", 200, { columns: [] })).toThrow("a list of columns");
    expect(() => reduceBody("ckan-records", 200, { success: true, result: { records: "x" } })).toThrow("a list of records");
  });
});

describe("the recorder's refusals", () => {
  it("writes nothing when a body holds a blocked key, which is also outside the requested columns", async () => {
    const { root: r, outcomes, lines } = await record([entry({ name: "rows", operation: "fetchRows" })], { leak: "blocked-column" });
    expect(outcomes[0]?.written).toBe(false);
    expect(outcomes[0]?.problems).toEqual([
      'request 1 returned the row key "owner_name", which is outside the requested columns and the row identifier',
      "request 1 holds the blocked field at [0].owner_name",
      "request 1 holds the blocked field at [1].owner_name",
      "request 1 holds the blocked field at [2].owner_name",
    ]);
    expect(readdirSync(fixturesDir(r))).toEqual([]);
    expect(lines.every((l) => l.startsWith("rows: not recorded: "))).toBe(true);
  });

  it("compares blocked keys without regard to case", async () => {
    // The portal names the blocked column OWNER_NAME; the mapping blocks owner_name. The entry asks for it by its portal name.
    const upper: LogicalTable = {
      ...TABLE,
      columns: TABLE.columns.map((c) => (c.name === "owner_name" ? { ...c, name: "OWNER_NAME" } : c)),
      rows: TABLE.rows.map(({ owner_name, ...rest }) => ({ ...rest, OWNER_NAME: owner_name ?? null })),
    };
    const { outcomes } = await record([entry({ name: "rows", operation: "fetchRows", columns: ["place_id", "OWNER_NAME"] })], { table: upper });
    expect(outcomes[0]?.written).toBe(false);
    expect(outcomes[0]?.problems).toEqual(["request 1 holds the blocked field at [0].OWNER_NAME", "request 1 holds the blocked field at [1].OWNER_NAME", "request 1 holds the blocked field at [2].OWNER_NAME"]);
  });

  it("writes nothing when a row holds a column outside the requested columns", async () => {
    const { outcomes } = await record([entry({ name: "rows", operation: "fetchRows" })], { leak: "extra-column" });
    expect(outcomes[0]?.problems).toEqual(['request 1 returned the row key "boro", which is outside the requested columns and the row identifier']);
  });

  it("allows the row identifier of each portal: :id, _id and the layer's objectIdField", async () => {
    const { outcomes } = await record([
      entry({ name: "s", operation: "fetchRows" }),
      entry({ name: "c", operation: "fetchRows", source: FAKE_SOURCES.ckan }),
      entry({ name: "a", operation: "fetchRows", source: FAKE_SOURCES.arcgis }),
    ]);
    expect(outcomes.map((o) => o.problems)).toEqual([[], [], []]);
  });

  it("writes nothing when a body holds an email address", async () => {
    const table = { ...TABLE, rows: [{ ...TABLE.rows[0], descr: "write to robin.novak@example.org" }] } as LogicalTable;
    const { outcomes } = await record([entry({ name: "rows", operation: "fetchRows" })], { table });
    expect(outcomes[0]?.problems).toEqual(["request 1 holds an email address at [0].descr"]);
  });

  it("writes nothing when a URL carries a token parameter, and never prints the token", async () => {
    const { outcomes, lines } = await record([entry({ name: "columns", operation: "listColumns" })], { leak: "token", failTest: false });
    expect(outcomes[0]?.problems).toEqual(["request 1 carries a token parameter in its URL"]);
    expect(lines.join("\n")).not.toContain("SECRET-TOKEN");
  });

  it("writes nothing when a request got no response", async () => {
    const broken = (() => Promise.reject(new TypeError("fetch failed"))) as typeof globalThis.fetch;
    const { outcomes } = await record([entry({ name: "columns", operation: "listColumns" })], { fetch: broken });
    expect(outcomes[0]?.problems).toEqual(["request 1 got no response (a network error or a timeout)"]);
  });

  it("writes nothing when a body is not JSON", async () => {
    const { fetch: inner } = portals();
    const html = ((input: RequestInfo | URL, init?: RequestInit) =>
      inner(input, init).then(() => new Response("<html>busy</html>", { status: 200, headers: { "content-type": "text/html" } }))) as typeof globalThis.fetch;
    const { outcomes } = await record([entry({ name: "columns", operation: "listColumns" })], { fetch: html });
    expect(outcomes[0]?.problems).toEqual(["the body of request 1 (HTTP 200) is not JSON"]);
  });

  it("writes nothing for a request to an endpoint it cannot reduce", async () => {
    const { outcomes } = await record([entry({ name: "columns", operation: "listColumns" })], { leak: "unknown-endpoint" });
    expect(outcomes[0]?.problems).toEqual(["request 1 goes to https://data.example.org/other/things.json, which the recorder cannot reduce"]);
  });

  it("writes nothing when the operation throws something other than a PortalError, or makes no request", async () => {
    expect((await record([entry({ name: "a", operation: "listColumns" })], { leak: "not-portal-error" })).outcomes[0]?.problems).toEqual(["the operation failed with TypeError, which is not a PortalError"]);
    root = undefined;
    const refused = (await record([entry({ name: "b", operation: "listColumns" })], { leak: "invalid-query" })).outcomes[0]?.problems ?? [];
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatch(/^made no request: socrata .*: invalid-query, columns\[0\] is a blocked field$/);
  });

  it("writes nothing when the mapping is missing or fails the schema", async () => {
    expect((await record([entry({ name: "a", operation: "listColumns", mapping: "cities/testcity/none.mapping.json" })])).outcomes[0]?.problems[0]).toMatch(/cannot be read: file is missing/);
    root = undefined;
    makeRoot({ ...MAPPING, fields: { ...MAPPING.fields, description: "owner_name" } });
    expect((await record([entry({ name: "a", operation: "listColumns" })])).outcomes[0]?.problems[0]).toMatch(/does not pass the schema: fields.description uses blocked field "owner_name"/);
  });

  it("prints no row values", async () => {
    const { lines } = await record([
      entry({ name: "rows", operation: "fetchRows" }),
      entry({ name: "leak", operation: "fetchRows", columns: ["place_id", "boro"] }),
      entry({ name: "search", operation: "searchAddresses", text: "central", limit: 5 }),
    ]);
    const printed = lines.join("\n");
    for (const v of VALUES) expect(printed, v).not.toContain(v);
  });
});

describe("the recorder's files", () => {
  it("replaces the earlier files of an entry and leaves other entries' files alone", async () => {
    const r = makeRoot();
    mkdirSync(join(fixturesDir(r), "socrata"), { recursive: true });
    writeFileSync(join(fixturesDir(r), "socrata", "meta.3.json"), "{}");
    writeFileSync(join(fixturesDir(r), "socrata", "meta-old.1.json"), "{}");
    await record([entry({ name: "meta", operation: "getDatasetMeta" })]);
    expect(readdirSync(join(fixturesDir(r), "socrata")).sort()).toEqual(["meta-old.1.json", "meta.1.json", "meta.2.json"]);
  });

  it("writes fixtures that the fake fetch replays, giving the same requests with no failure", async () => {
    const entries = [
      entry({ name: "s-rows", operation: "fetchRows", where: [{ column: "place_id", value: "P1" }], pageSize: 2 }),
      entry({ name: "c-meta", operation: "getDatasetMeta", source: FAKE_SOURCES.ckan }),
      entry({ name: "a-search", operation: "searchAddresses", source: FAKE_SOURCES.arcgis, text: "central", limit: 5 }),
    ];
    const { root: r } = await record(entries);
    const recorded = loadFixtures(fixturesDir(r)).map((f) => f.fixture);
    expect(recorded).toHaveLength(5);
    const replay = fakeFetch(recorded);
    const adapters = scriptedAdapters()({ fetch: replay.fetch });
    for await (const page of adapters.for(FAKE_SOURCES.socrata).fetchRows(FAKE_SOURCES.socrata, { columns: ["descr", "event_date", "house", "place_id", "rec_id", "street"], blockedFields: ["owner_name"], where: [{ column: "place_id", value: "P1" }], pageSize: 2 })) {
      expect(page).toHaveLength(2);
    }
    await adapters.for(FAKE_SOURCES.ckan).getDatasetMeta(FAKE_SOURCES.ckan);
    await adapters.for(FAKE_SOURCES.arcgis).searchAddresses(FAKE_SOURCES.arcgis, { text: "central", limit: 5, columns: ["house", "place_id", "street"], blockedFields: ["owner_name"] });
    expect(replay.failures).toEqual([]);
    expect(replay.uses).toEqual([1, 1, 1, 1, 1]);
  });
});

describe("the fixtures:record command", () => {
  const plan = (entries: unknown[]): string => JSON.stringify({ entries });

  it("records the named entries only, and exits 0", async () => {
    const r = makeRoot();
    writeFileSync(join(fixturesDir(r), "plan.json"), plan([entry({ name: "columns", operation: "listColumns" }), entry({ name: "meta", operation: "getDatasetMeta" })]));
    const lines: string[] = [];
    const code = await main(["--entry", "meta"], { root: r, fetch: portals().fetch, createAdapters: scriptedAdapters(), now: () => NOW, print: (l) => lines.push(l) });
    expect(code).toBe(0);
    expect(readdirSync(join(fixturesDir(r), "socrata")).sort()).toEqual(["meta.1.json", "meta.2.json"]);
    expect(lines[lines.length - 1]).toBe("Recorded 1 entry.");
  });

  it("exits 1 when an entry is refused, when the plan is invalid, and for an unknown entry or argument", async () => {
    const r = makeRoot();
    const run = (args: string[], leak?: Leak) => main(args, { root: r, fetch: portals().fetch, createAdapters: scriptedAdapters(leak), now: () => NOW, print: () => undefined });
    writeFileSync(join(fixturesDir(r), "plan.json"), plan([entry({ name: "rows", operation: "fetchRows" })]));
    expect(await run([], "extra-column")).toBe(1);
    expect(await run(["--entry", "nope"])).toBe(1);
    expect(await run(["--all"])).toBe(1);
    writeFileSync(join(fixturesDir(r), "plan.json"), plan([entry({ name: "rows", operation: "fetchRows" }), entry({ name: "rows", operation: "listColumns" })]));
    expect(await run([])).toBe(1);
    writeFileSync(join(fixturesDir(r), "plan.json"), plan([{ name: "x", mapping: MAPPING_PATH, operation: "deleteRows" }]));
    expect(await run([])).toBe(1);
  });

  it("uses createAdapters from src/adapters.ts by default: the Socrata and CKAN adapters record, and a portal type with no adapter yet is refused", async () => {
    const r = makeRoot();
    const outcomes: Plan["entries"] = [
      entry({ name: "columns", operation: "listColumns" }),
      entry({ name: "ckan-columns", operation: "listColumns", source: FAKE_SOURCES.ckan }),
      entry({ name: "arcgis-columns", operation: "listColumns", source: FAKE_SOURCES.arcgis }),
    ];
    const result = await recordPlan({ entries: outcomes }, { root: r, fetch: portals().fetch, print: () => undefined });
    expect(result[0]).toMatchObject({ written: true, files: ["socrata/columns.1.json"], problems: [] });
    expect(result[1]).toMatchObject({ written: true, files: ["ckan/ckan-columns.1.json"], problems: [] });
    expect(result[2]?.problems[0]).toMatch(/^made no request: arcgis .*: unsupported, no adapter is registered for the portal type arcgis$/);
    expect(() => createAdapters().for(FAKE_SOURCES.arcgis)).toThrow(PortalError);
  });
});

describe("column-list entries (decision 18)", () => {
  const BLOCKED = ["owner_name"];
  const columnList = (over: Partial<ColumnListEntry> = {}): ColumnListEntry => ({ name: "columns", operation: "listColumns", source: FAKE_SOURCES.ckan, blockedFields: BLOCKED, ...over });

  it("parses an entry that names no mapping, only listColumns with a source block and blockedFields", () => {
    expect(PlanEntrySchema.safeParse(columnList()).success).toBe(true);
    expect(isColumnListEntry(columnList())).toBe(true);
    expect(isColumnListEntry(entry({ name: "rows", operation: "fetchRows" }))).toBe(false);
    for (const bad of [
      { ...columnList(), operation: "fetchRows" },
      { ...columnList(), mapping: MAPPING_PATH },
      { name: "columns", operation: "listColumns", blockedFields: BLOCKED },
      { ...columnList(), source: { ...FAKE_SOURCES.ckan, resourceId: "NOT-A-UUID" } },
      { ...columnList(), blockedFields: [""] },
      { name: "columns", operation: "listColumns", source: FAKE_SOURCES.ckan },
    ]) {
      expect(PlanEntrySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("records the column list with no mapping on disk, and each recording carries blockedFields in place of a mapping", async () => {
    root = mkdtempSync(join(tmpdir(), "cdk-record-"));
    mkdirSync(fixturesDir(root), { recursive: true });
    const { fetch } = portals();
    const lines: string[] = [];
    const outcomes = await recordPlan({ entries: [columnList(), columnList({ name: "s-columns", source: FAKE_SOURCES.socrata })] }, { root, fetch, now: () => NOW, print: (l) => lines.push(l) });
    expect(outcomes.map((o) => [o.written, o.files, o.problems])).toEqual([
      [true, ["ckan/columns.1.json"], []],
      [true, ["socrata/s-columns.1.json"], []],
    ]);
    const f = readFixture(root, "ckan/columns.1.json");
    expect(Object.keys(f)).toEqual(["recordedAt", "blockedFields", "request", "response"]);
    expect(f).toMatchObject({ blockedFields: BLOCKED, request: { method: "GET" } });
    expect(new URL(f.request.url).searchParams.get("limit")).toBe("0");
    expect((f.response.body as { result: { records: unknown[] } }).result.records).toEqual([]);
    expect(JSON.stringify(f)).not.toContain("Robin");
    expect(lines).toEqual([
      "ckan/columns.1.json HTTP 200",
      "columns: 1 request recorded, the operation ended without error",
      "socrata/s-columns.1.json HTTP 200",
      "s-columns: 1 request recorded, the operation ended without error",
    ]);
  });

  it("treats the entry's blockedFields as blocked, compared without regard to case, and refuses any row", async () => {
    // A scripted adapter whose column-list request reads a row, as no real column-list request does.
    const leaky = (context: AdapterContext): Adapters => ({
      for: () =>
        ({
          async listColumns() {
            const params = new URLSearchParams({ resource_id: FAKE_SOURCES.ckan.resourceId, fields: "place_id,owner_name,_id", sort: "_id", limit: "1" });
            const response = await (context.fetch as typeof globalThis.fetch)(`${FAKE_SOURCES.ckan.baseUrl}/api/3/action/datastore_search?${params}`);
            await response.text();
            return [];
          },
        }) as unknown as PortalAdapter,
    });
    root = mkdtempSync(join(tmpdir(), "cdk-record-"));
    mkdirSync(fixturesDir(root), { recursive: true });
    const outcomes = await recordPlan({ entries: [columnList({ blockedFields: ["OWNER_NAME"] })] }, { root, fetch: portals().fetch, createAdapters: leaky, now: () => NOW, print: () => undefined });
    expect(outcomes[0]?.written).toBe(false);
    expect(outcomes[0]?.problems).toEqual([
      'request 1 returned the row key "place_id", which is outside the requested columns and the row identifier',
      'request 1 returned the row key "owner_name", which is outside the requested columns and the row identifier',
      "request 1 holds the blocked field at result.records[0].owner_name",
    ]);
    expect(readdirSync(fixturesDir(root))).toEqual([]);
  });

  it("refuses a recording that names both a mapping and blockedFields", () => {
    const base = { recordedAt: NOW.toISOString(), request: { method: "GET", url: "https://ckan.example.org/api/3/action/datastore_search?limit=0" }, response: { status: 200, headers: {}, body: {} } };
    expect(FixtureSchema.safeParse({ ...base, mapping: MAPPING_PATH }).success).toBe(true);
    expect(FixtureSchema.safeParse({ ...base, blockedFields: BLOCKED }).success).toBe(true);
    expect(FixtureSchema.safeParse({ ...base, mapping: MAPPING_PATH, blockedFields: BLOCKED }).success).toBe(false);
    expect(FixtureSchema.safeParse(base).success).toBe(false);
  });
});
