/**
 * Property PA4: blocked fields never pass the adapter (design.md, "Correctness properties"; build-spec property 11,
 * the adapter step). Requirements 3.1, 3.2 and 4.1 to 4.4. The rows are then normalised, so the property also shows
 * that nothing marked reaches records, places or rejects; kit-core's P9 and P10 prove the normaliser step on its own.
 * Built snapshots (requirement 11.3, task 11.1): `buildSnapshot` over the rows the adapter read, and over the raw table
 * rows, which hold every blocked and unrequested column, gives a snapshot with no blocked key and no blocked value.
 *
 * Blocked and unrequested columns hold generated person-like names, phone numbers and email addresses wrapped in
 * `MARK`, and requested columns never hold `MARK`, so any marked text in an output is a blocked value that got
 * through. A leaky portal adds such values to every row, search hit, metadata document and error body, under the
 * blocked names (also upper-cased), the unrequested column and a nested object, and may replace a requested value
 * with an array that holds one. Nothing uses the network.
 */
import fc from "fast-check";
import { normaliseBatch, requestedColumns, type Mapping, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { allowedColumns } from "../src/rows";
import { cleanSearchText } from "../src/search";
import { buildSnapshot, serialiseSnapshot } from "../src/snapshot";
import { findKeys } from "../../../scripts/privacy";
import type { AdapterContext, Equals, PortalType } from "../src/types";
import { BLOCKED_COLUMNS, emailAddress, MARK, mappingSetArb, NOW, personName, phoneNumber, PROPERTY_TIMEOUT_MS, RUNS, tableArb, UNREQUESTED_COLUMN } from "./arbitraries";
import { fakePortals, kitTypeOf, type FakePortal, type Injection } from "./fake-portals";
import { collect } from "./recorded";
import { forbiddenColumnsNamed } from "./request-columns";

const PORTALS: PortalType[] = ["socrata", "ckan", "arcgis"];

/** fake: an app token for the deployment. It must never appear in a URL or an error. */
const TOKEN = "pa4-app-token-5f0c2b9e";

const marked = (text: string): string => `${MARK}${text}${MARK}`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The row identifiers, which the adapters request for their own checks and which the leaks never replace. */
const ROW_IDS = new Set([":id", "_id", "OBJECTID"]);

/**
 * A `fetch` that passes every request to `fetch` and adds marked values to the JSON it answers: to the top-level
 * object, to each element of a top-level array (Socrata rows, hits and column lists), and to CKAN `result`,
 * `result.records` and `result.fields`, ArcGIS `features[].attributes` and `fields`. It leaves the other nested
 * objects alone, so that the layer's time reference and capabilities keep their meaning. With `nested`, a requested
 * `street` value in a row becomes an array holding a marked value.
 */
function leaky(fetch: typeof globalThis.fetch, mapping: Mapping, value: string, nested: boolean): typeof globalThis.fetch {
  const leak = (o: Record<string, unknown>, row: boolean): void => {
    for (const column of mapping.blockedFields) {
      o[column] = value;
      o[column.toUpperCase()] = value;
    }
    o[UNREQUESTED_COLUMN] = value;
    o.leaked_object = { [mapping.blockedFields[0] as string]: value };
    if (row && nested && Object.hasOwn(o, "street")) o.street = [value];
  };
  const isRow = (o: Record<string, unknown>): boolean => Object.keys(o).some((k) => ROW_IDS.has(k)) || !Object.hasOwn(o, "fieldName");
  const addLeaks = (body: unknown): unknown => {
    if (Array.isArray(body)) {
      for (const o of body) if (isObject(o)) leak(o, isRow(o));
      return body;
    }
    if (!isObject(body)) return body;
    leak(body, false);
    const result = body.result;
    if (isObject(result)) {
      leak(result, false);
      for (const key of ["records", "fields"] as const) {
        const list = result[key];
        if (Array.isArray(list)) for (const o of list) if (isObject(o)) leak(o, key === "records");
      }
    }
    if (Array.isArray(body.features)) for (const f of body.features) if (isObject(f) && isObject(f.attributes)) leak(f.attributes, true);
    if (Array.isArray(body.fields)) for (const o of body.fields) if (isObject(o)) leak(o, false);
    return body;
  };
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await fetch(input, init);
    const text = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return new Response(text, { status: response.status, headers: response.headers });
    }
    return new Response(JSON.stringify(addLeaks(body)), { status: response.status, headers: response.headers });
  }) as typeof globalThis.fetch;
}

/** Error answers in the shapes the portals document (V4, V17, V31, V40), holding a marked value wherever they hold text. */
function failureAnswers(value: string): Injection[] {
  return [
    { status: 400, body: { errorCode: value, message: value, data: { column: value } } },
    { status: 400, body: { errorCode: "query.soql.no-such-column", message: value, data: { column: value } } },
    { status: 404, body: { code: value, error: true, message: value } },
    { status: 409, body: { success: false, error: { __type: "Validation Error", fields: [`invalid value "${value}"`, value] } } },
    { status: 409, body: { success: false, error: { __type: "Validation Error", query: ['invalid value "owner_name"', value] } } },
    { status: 403, body: { success: false, error: { __type: value, message: value } } },
    { status: 200, body: { error: { code: 400, message: value, details: [value] } } },
    { status: 200, body: { error: { code: 498, message: value, messageCode: value, details: [value] } } },
    { status: 200, body: { error: { code: 500, message: value, details: [value] } } },
    { status: 500, text: value },
    { status: 503, headers: { "retry-after": "1" }, text: value },
    { status: 429, headers: { "retry-after": "1" }, body: { message: value } },
    { status: 200, text: `<html>${value}</html>` },
    { status: 200, body: { unexpected: value } },
  ];
}
const FAILURE_SHAPES = failureAnswers("").length;

const caseArb = fc.record({
  spec: tableArb,
  set: mappingSetArb,
  leakValue: fc.oneof(personName, phoneNumber, emailAddress).map(marked),
  nested: fc.boolean(),
  /** Search text: a person-like value, marked or not, or an address or trade name that finds hits. */
  text: fc.oneof(
    { weight: 1, arbitrary: personName },
    { weight: 1, arbitrary: emailAddress },
    { weight: 1, arbitrary: phoneNumber },
    { weight: 1, arbitrary: personName.map(marked) },
    { weight: 4, arbitrary: fc.constantFrom("413 CENTRAL", "CENTRAL PARK", "O'HARA'S WAY", "MAIN ST", "JOE'S PIZZA", "SUBWAY") },
  ),
  /** Sometimes the search text is instead a blocked value of the table, picked by this number. */
  textFromTable: fc.oneof({ weight: 3, arbitrary: fc.constant(undefined) }, { weight: 1, arbitrary: fc.nat() }),
  limit: fc.integer({ min: 1, max: 50 }),
  pageSize: fc.integer({ min: 1, max: 7 }),
  /** A row condition on the place identifier: none, a place, or a marked value. */
  place: fc.oneof(fc.constant(undefined), fc.constantFrom("P1", "P2"), personName.map(marked)),
  failure: fc.option(fc.record({ at: fc.integer({ min: 1, max: 12 }), shape: fc.integer({ min: 0, max: FAILURE_SHAPES - 1 }) }), { nil: undefined }),
});

/** No marked text anywhere in a value. */
function expectUnmarked(value: unknown, what: string): void {
  expect(JSON.stringify(value) ?? "", what).not.toContain(MARK);
}

describe("Property PA4: blocked fields never pass the adapter", () => {
  it("never names a blocked field in a request, and lets no blocked key or blocked value into rows, hits, metadata, errors or normalised output", async () => {
    // Portal reads that gave rows, hits and errors, so that no check is empty.
    const seen = { rows: 0, hits: 0, errors: 0, snapshots: 0 };
    await fc.assert(
      fc.asyncProperty(caseArb, async (c) => {
        const { table } = c.spec;
        const blockedValues = table.rows.flatMap((r) => [...BLOCKED_COLUMNS, UNREQUESTED_COLUMN].map((col) => r[col])).filter((v): v is string => typeof v === "string");
        const text = c.textFromTable !== undefined && blockedValues.length > 0 ? (blockedValues[c.textFromTable % blockedValues.length] as string) : c.text;
        const inner = text.replaceAll(MARK, "").toLowerCase();
        const cleaned = cleanSearchText(text).toLowerCase();

        const fakes = fakePortals({
          table,
          inject: (request) => (c.failure !== undefined && request.n === c.failure.at ? failureAnswers(c.leakValue)[c.failure.shape] : undefined),
        });
        for (const portal of PORTALS) {
          const fake: FakePortal = fakes[portal];
          const mapping = c.set.byPortal[portal];
          const context: AdapterContext = { sleep: async () => undefined, random: () => 0, socrataAppToken: TOKEN, fetch: leaky(fake.fetch, mapping, c.leakValue, c.nested) };
          const adapter = createAdapters(context).for(fake.source);
          const errors: PortalError[] = [];
          const attempt = async <T>(run: () => Promise<T>): Promise<T | undefined> => {
            try {
              return await run();
            } catch (error) {
              // Adapters throw PortalError and nothing else.
              expect(error, portal).toBeInstanceOf(PortalError);
              errors.push(error as PortalError);
              return undefined;
            }
          };

          const where: Equals[] = c.place === undefined ? [] : [{ column: mapping.place.idField, value: c.place }];
          const columns = await attempt(() => adapter.listColumns(fake.source));
          const meta = await attempt(() => adapter.getDatasetMeta(fake.source));
          const pages = await attempt(() => collect(adapter.fetchRows(fake.source, rowQueryFor(mapping, where, c.pageSize))));
          const hits = await attempt(() => adapter.searchAddresses(fake.source, searchQueryFor(mapping, text, c.limit)));

          // Requests: never a blocked field or an unrequested column; the token only in Socrata's header.
          for (const r of fake.requests) {
            expect(forbiddenColumnsNamed(r.url, [...mapping.blockedFields, UNREQUESTED_COLUMN]), r.kind).toEqual([]);
            expect(r.url.href, r.kind).not.toContain(TOKEN);
            expect(r.token, r.kind).toBe(portal === "socrata" ? TOKEN : undefined);
          }

          // Rows and hits: only the query's columns, only text, numbers and true or false, and nothing marked.
          const blocked = new Set(mapping.blockedFields.map((b) => b.toLowerCase()));
          const rowColumns = new Set(allowedColumns(requestedColumns(mapping), mapping.blockedFields));
          const hitColumns = new Set(allowedColumns(placeColumns(mapping), mapping.blockedFields));
          const rows: RawRow[] = pages?.flat() ?? [];
          for (const [list, allowed, what] of [
            [rows, rowColumns, "row"],
            [hits ?? [], hitColumns, "hit"],
          ] as const) {
            for (const row of list) {
              for (const [key, value] of Object.entries(row)) {
                expect(allowed.has(key), `${portal} ${what} key ${key}`).toBe(true);
                expect(blocked.has(key.toLowerCase()), `${portal} ${what} key ${key}`).toBe(false);
                expect(typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)), `${portal} ${what} ${key}`).toBe(true);
              }
              expectUnmarked(row, `${portal} ${what}`);
            }
          }

          // Metadata keeps only the keys the kit reads (requirement 4.3).
          for (const column of columns ?? []) expect(Object.keys(column).sort(), portal).toEqual(["dataTypeName", "fieldName", "name"]);
          expectUnmarked(columns, `${portal} columns`);
          for (const key of Object.keys(meta ?? {})) expect(["rowCount", "updatedAt"], portal).toContain(key);
          expectUnmarked(meta, `${portal} meta`);

          // Errors hold no row value, no search text and no token (requirement 4.4).
          for (const error of errors) {
            const told = JSON.stringify({ message: error.message, code: error.code, portal: error.portal, endpoint: error.endpoint, status: error.status, portalCode: error.portalCode, columns: error.columns });
            expect(told, error.message).not.toContain(MARK);
            expect(told, error.message).not.toContain(TOKEN);
            expect(told.toLowerCase(), error.message).not.toContain(inner);
            if (cleaned !== "") expect(told.toLowerCase(), error.message).not.toContain(cleaned);
          }

          // Normalised output: nothing marked in records, places or rejects, and no blocked key in a reject's row.
          const result = normaliseBatch({ mapping, timezone: table.timezone, rows, loadedAt: NOW.toISOString(), now: NOW });
          expectUnmarked(result, `${portal} normalised`);
          for (const reject of result.rejects) for (const key of Object.keys(reject.row)) expect(blocked.has(key.toLowerCase()), key).toBe(false);

          // Built snapshots: from the rows the adapter read, and from the raw table rows with every blocked and unrequested column.
          const listed = columns ?? table.columns.map((col) => ({ fieldName: col.name, name: col.label ?? col.name, dataTypeName: kitTypeOf(col) }));
          for (const [from, what] of [
            [rows, "read rows"],
            [table.rows, "raw rows"],
          ] as const) {
            const built = buildSnapshot({ mapping, columns: listed, takenAt: NOW.toISOString(), sourceUpdatedAt: meta?.updatedAt, scope: { kind: "all" }, rows: from });
            expect(built.ok, `${portal} snapshot of ${what}`).toBe(true);
            if (!built.ok) continue;
            expect(findKeys(built.value, new Set([...mapping.blockedFields, UNREQUESTED_COLUMN])), `${portal} snapshot of ${what}`).toEqual([]);
            for (const row of built.value.rows) for (const key of Object.keys(row)) expect(rowColumns.has(key), `${portal} snapshot of ${what}: ${key}`).toBe(true);
            expect(serialiseSnapshot(built.value), `${portal} snapshot of ${what}`).not.toContain(MARK);
            if (what === "read rows" && built.value.rows.length > 0) seen.snapshots += 1;
          }
          expect(fake.violations).toEqual([]);
          if (rows.length > 0) seen.rows += 1;
          if ((hits ?? []).length > 0) seen.hits += 1;
          if (errors.length > 0) seen.errors += 1;
        }
      }),
      RUNS,
    );
    // 200 runs make 600 portal reads.
    expect(seen.rows).toBeGreaterThan(150);
    expect(seen.hits).toBeGreaterThan(20);
    expect(seen.errors).toBeGreaterThan(100);
    expect(seen.snapshots).toBeGreaterThan(150);
    // 200 runs against the fake portals take several seconds while the whole suite runs in parallel.
  }, PROPERTY_TIMEOUT_MS);
});
