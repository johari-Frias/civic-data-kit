/**
 * Property PA1: query safety (design.md, "Correctness properties"; build-spec property 5). Requirements 3.2, 3.3,
 * 3.4 and 6.1 to 6.6. Every request goes to a fake portal, which parses it with the dialect parsers; nothing uses
 * the network.
 */
import fc from "fast-check";
import { requestedColumns, type FieldRef, type Mapping } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import { rowQueryFor, searchQueryFor } from "../src/queries";
import { allowedColumns } from "../src/rows";
import { buildSearchPlan, cleanSearchText, type PlanNode } from "../src/search";
import type { AdapterContext, Equals, PortalType, RowQuery, SearchQuery } from "../src/types";
import { BLOCKED_COLUMNS, equalsValue, adversarialText, mappingSetArb, RUNS, tableArb, UNREQUESTED_COLUMN } from "./arbitraries";
import { parseArcgisEquals, parseArcgisPlan, parseCkanSql, parseSoqlEquals, parseSoqlPlan } from "./dialects";
import { fakePortals, type FakePortal, type FakeRequest } from "./fake-portals";
import { collect, rejection } from "./recorded";
import { forbiddenColumnsNamed } from "./request-columns";

const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };
const PORTALS: PortalType[] = ["socrata", "ckan", "arcgis"];

/** The cleaned search alphabet (requirement 6.1). */
const CLEANED_RE = /^[A-Z0-9 '\-/&]*$/;
/** The ArcGIS number literal for a row condition on a number column. */
const ARCGIS_NUMBER_RE = /^-?\d+(\.\d+)?$/;
/** Columns of the generated tables that row conditions may compare: text and number columns. */
const COMPARABLE = new Set(["rec_id", "place_id", "house", "street", "boro", "zip", "status", "sev", "descr", "cat", "score", "units", "trade"]);
/** Column names that must never appear in a request: the blocked fields and a column no mapping requests. */
const NEVER_NAMED = new Set([...BLOCKED_COLUMNS, UNREQUESTED_COLUMN].map((c) => c.toLowerCase()));

const adapterFor = (fake: FakePortal) => createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);

const names = (url: URL): string[] => [...url.searchParams.keys()].sort();
const param = (url: URL, name: string): string => {
  const value = url.searchParams.get(name);
  if (value === null) throw new Error(`the request has no ${name}`);
  return value;
};

function leaves(plan: PlanNode): Array<Extract<PlanNode, { column: string }>> {
  return plan.op === "and" || plan.op === "or" ? plan.nodes.flatMap(leaves) : [plan];
}

function refColumnsOf(ref: FieldRef | undefined): string[] {
  if (ref === undefined) return [];
  if (typeof ref === "string") return [ref];
  return "join" in ref ? ref.join : ref.first;
}

/** No request names a blocked field or an unrequested column, in its path or in any parameter. */
function expectNothingForbiddenNamed(requests: readonly FakeRequest[]): void {
  for (const r of requests) expect(forbiddenColumnsNamed(r.url, NEVER_NAMED), r.kind).toEqual([]);
}

/** Every LIKE pattern ends with its only `%`, and holds no `_` and no backslash before it. */
function expectSafeLikePatterns(text: string): void {
  for (const m of text.matchAll(/LIKE ('(?:[^']|'')*')/g)) {
    const pattern = (m[1] as string).slice(1, -1).replaceAll("''", "'");
    expect(pattern.endsWith("%"), pattern).toBe(true);
    expect(pattern.slice(0, -1), pattern).not.toMatch(/[%_\\]/);
  }
}

// ---------------------------------------------------------------- search

/** The metadata request each adapter makes before a search, with its exact parameter names. */
const SEARCH_METADATA: Record<PortalType, { kind: string; parameters: string[] }> = {
  socrata: { kind: "socrata:columns", parameters: [] },
  ckan: { kind: "ckan:fields", parameters: ["limit", "resource_id"] },
  arcgis: { kind: "arcgis:layer", parameters: ["f"] },
};

/** Checks one search request against the plan and query it was built from. Returns the condition or statement text. */
const SEARCH_REQUEST: Record<PortalType, (url: URL, plan: PlanNode, query: SearchQuery, fake: FakePortal) => string> = {
  socrata(url, plan, query, fake) {
    const columns = allowedColumns(query.columns, query.blockedFields).join(",");
    expect(names(url)).toEqual(["$group", "$limit", "$order", "$select", "$where"]);
    expect([param(url, "$select"), param(url, "$group"), param(url, "$order")]).toEqual([columns, columns, columns]);
    expect(param(url, "$limit")).toBe(String(query.limit));
    const where = param(url, "$where");
    expect(parseSoqlPlan(where, fake.kitTypes)).toEqual({ ok: true, value: plan });
    return where;
  },
  ckan(url, plan, query, fake) {
    const columns = allowedColumns(query.columns, query.blockedFields);
    expect(names(url)).toEqual(["sql"]);
    const sql = param(url, "sql");
    const resourceId = (fake.source as { resourceId: string }).resourceId;
    expect(parseCkanSql(sql, fake.kitTypes)).toEqual({ ok: true, value: { columns, resourceId, plan, orderBy: columns, limit: query.limit } });
    return sql;
  },
  arcgis(url, plan, query, fake) {
    const columns = allowedColumns(query.columns, query.blockedFields).join(",");
    expect(names(url)).toEqual(["f", "orderByFields", "outFields", "resultRecordCount", "returnDistinctValues", "returnGeometry", "where"]);
    expect([param(url, "outFields"), param(url, "orderByFields")]).toEqual([columns, columns]);
    // The fake layer's maxRecordCount is 1 000, so the limit is never cut here.
    expect([param(url, "resultRecordCount"), param(url, "returnDistinctValues"), param(url, "returnGeometry"), param(url, "f")]).toEqual([String(query.limit), "true", "false", "json"]);
    const where = param(url, "where");
    expect(parseArcgisPlan(where, fake.kitTypes)).toEqual({ ok: true, value: plan });
    return where;
  },
};

const searchCase = fc.record({ spec: tableArb, set: mappingSetArb, text: adversarialText, limit: fc.integer({ min: 1, max: 50 }) });

// ---------------------------------------------------------------- row conditions

/** Values for row conditions: adversarial text, and number-like text for number columns. */
const conditionValue = fc.oneof({ weight: 3, arbitrary: equalsValue }, { weight: 1, arbitrary: fc.constantFrom("413", "12", "0", "-12.5", "0.5", "1e3", "12A", " 12", "P1", "MANHATTAN") });

const rowCase = mappingSetArb.chain((set) => {
  const comparable = requestedColumns(set.byPortal.socrata).filter((c) => COMPARABLE.has(c));
  const condition: fc.Arbitrary<Equals> = fc.record({ column: fc.constantFrom(...comparable), value: conditionValue });
  return fc.record({ spec: tableArb, set: fc.constant(set), where: fc.array(condition, { maxLength: 3 }), pageSize: fc.integer({ min: 1, max: 7 }) });
});

/** Checks every request of one row read against its query. */
const ROW_REQUESTS: Record<PortalType, (requests: readonly FakeRequest[], query: RowQuery, fake: FakePortal) => void> = {
  socrata(requests, query) {
    const reads = requests.filter((r) => r.kind === "socrata:rows");
    expect(reads.length).toBeGreaterThan(0);
    expect(requests.filter((r) => r.kind !== "socrata:rows" && r.kind !== "socrata:view")).toEqual([]);
    for (const r of requests.filter((x) => x.kind === "socrata:view")) expect(names(r.url)).toEqual([]);
    for (const { url } of reads) {
      expect(names(url)).toEqual(["$limit", "$offset", "$order", "$select", ...(query.where.length > 0 ? ["$where"] : [])].sort());
      expect(param(url, "$select")).toBe([...allowedColumns(query.columns, query.blockedFields), ":id"].join(","));
      expect(param(url, "$order")).toBe(":id");
      if (query.where.length > 0) expect(parseSoqlEquals(param(url, "$where"))).toEqual({ ok: true, value: query.where });
    }
  },
  ckan(requests, query) {
    const values = new Map<string, string>();
    let possible = true;
    for (const { column, value } of query.where) {
      if (values.has(column) && values.get(column) !== value) possible = false;
      values.set(column, value);
    }
    if (!possible) {
      // Two conditions on one column with different values cannot both hold: no request is made.
      expect(requests).toEqual([]);
      return;
    }
    const reads = requests.filter((r) => r.kind === "ckan:rows");
    expect(reads.length).toBeGreaterThan(0);
    expect(requests.filter((r) => r.kind !== "ckan:rows" && r.kind !== "ckan:resource")).toEqual([]);
    for (const r of requests.filter((x) => x.kind === "ckan:resource")) expect(names(r.url)).toEqual(["id"]);
    for (const { url } of reads) {
      expect(names(url)).toEqual(["fields", "include_total", "limit", "offset", "resource_id", "sort", ...(values.size > 0 ? ["filters"] : [])].sort());
      expect(param(url, "fields")).toBe([...new Set([...allowedColumns(query.columns, query.blockedFields), "_id"])].join(","));
      expect([param(url, "sort"), param(url, "include_total")]).toEqual(["_id", "false"]);
      if (values.size > 0) expect(JSON.parse(param(url, "filters"))).toEqual(Object.fromEntries(values));
    }
  },
  arcgis(requests, query, fake) {
    const layers = requests.filter((r) => r.kind === "arcgis:layer");
    expect(layers.length).toBeGreaterThan(0);
    for (const r of layers) expect(names(r.url)).toEqual(["f"]);
    const reads = requests.filter((r) => r.kind === "arcgis:rows");
    expect(requests.filter((r) => r.kind !== "arcgis:rows" && r.kind !== "arcgis:layer")).toEqual([]);
    if (query.where.some((e) => fake.kitTypes[e.column] === "number" && !ARCGIS_NUMBER_RE.test(e.value))) {
      // A value that cannot match a number column: no row can match, so no query is made.
      expect(reads).toEqual([]);
      return;
    }
    expect(reads.length).toBeGreaterThan(0);
    const expected = query.where.map((e) => ({ column: e.column, value: e.value, quoted: fake.kitTypes[e.column] === "text" }));
    for (const { url } of reads) {
      expect(names(url)).toEqual(["f", "orderByFields", "outFields", "resultOffset", "resultRecordCount", "returnGeometry", "where"]);
      expect(param(url, "outFields")).toBe([...allowedColumns(query.columns, query.blockedFields), "OBJECTID"].join(","));
      expect([param(url, "orderByFields"), param(url, "returnGeometry"), param(url, "f")]).toEqual(["OBJECTID ASC", "false", "json"]);
      const where = param(url, "where");
      if (query.where.length === 0) expect(where).toBe("1=1");
      expect(parseArcgisEquals(where)).toEqual({ ok: true, value: expected });
    }
  },
};

// ---------------------------------------------------------------- refusals

const BLOCKED_VARIANT = fc.tuple(fc.constantFrom(...BLOCKED_COLUMNS), fc.constantFrom("same", "upper", "mixed")).map(([c, form]) =>
  form === "same" ? c : form === "upper" ? c.toUpperCase() : c.replace(/(^|_)([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase()),
);
/** Names that are not plain identifiers, among them Socrata's computed-region columns (decision 14). */
const NOT_PLAIN = fc.constantFrom(":@computed_region_efsh_h5xi", ":id", "owner name", "1st_column", "a-b", "a;b", 'a"b', "a'b", "", "naïve", "a.b", "*", "a)b", "a OR 1=1", "a\nb");

type Corruption =
  | { at: "row-columns"; name: string }
  | { at: "row-where"; name: string }
  | { at: "search-columns"; name: string }
  | { at: "row-where-outside" }
  | { at: "search-reference"; name: string; reference: "address" | "tradeName"; shape: "single" | "join" | "first" };

const corruptionArb: fc.Arbitrary<Corruption> = fc.oneof(
  fc.record({ at: fc.constantFrom("row-columns" as const, "row-where" as const, "search-columns" as const), name: fc.oneof(BLOCKED_VARIANT, NOT_PLAIN) }),
  fc.constant({ at: "row-where-outside" as const }),
  fc.record({
    at: fc.constant("search-reference" as const),
    name: fc.oneof(BLOCKED_VARIANT, NOT_PLAIN),
    reference: fc.constantFrom("address" as const, "tradeName" as const),
    shape: fc.constantFrom("single" as const, "join" as const, "first" as const),
  }),
);

/** The column outside every generated query that a corrupted condition names. */
const OUTSIDE = "zip_plus_four";

function corrupt(mapping: Mapping, c: Corruption): { row?: RowQuery; search?: SearchQuery; named: string } {
  if (c.at === "row-columns") return { row: { ...rowQueryFor(mapping, []), columns: [...requestedColumns(mapping), c.name] }, named: c.name };
  if (c.at === "row-where") return { row: rowQueryFor(mapping, [{ column: c.name, value: "P1" }]), named: c.name };
  if (c.at === "row-where-outside") return { row: rowQueryFor(mapping, [{ column: OUTSIDE, value: "P1" }]), named: OUTSIDE };
  const base = searchQueryFor(mapping, "413 CENTRAL", 10);
  if (c.at === "search-columns") return { search: { ...base, columns: [...base.columns, c.name] }, named: c.name };
  const ref: FieldRef = c.shape === "single" ? c.name : c.shape === "join" ? { join: ["street", c.name], separator: " " } : { first: [c.name, "street"] };
  return { search: { ...base, [c.reference]: ref }, named: c.name };
}

// ---------------------------------------------------------------- the property

describe("Property PA1: query safety", () => {
  it("builds, for any search text, requests with the expected parameters whose conditions parse back to the plan, with safe literals, and none for text that cleans to nothing", async () => {
    // Portal searches that sent a request, and runs whose text cleaned to nothing, so that neither branch is empty.
    const seen = { searched: 0, empty: 0 };
    await fc.assert(
      fc.asyncProperty(searchCase, async ({ spec, set, text, limit }) => {
        const cleaned = cleanSearchText(text);
        expect(cleaned).toMatch(CLEANED_RE);
        expect(cleaned.length).toBeLessThanOrEqual(100);
        expect(cleaned).toBe(cleaned.trim());
        expect(cleaned).not.toMatch(/ {2}/);
        const words = cleaned.split(" ");
        const allowedValues = new Set([cleaned, words[0], words.slice(1).join(" ")]);

        const fakes = fakePortals({ table: spec.table });
        for (const portal of PORTALS) {
          const fake = fakes[portal];
          const query = searchQueryFor(set.byPortal[portal], text, limit);
          const hits = await adapterFor(fake).searchAddresses(fake.source, query);
          const searches = fake.requests.filter((r) => r.kind.endsWith(":search"));
          if (cleaned === "") {
            // Text that cleans to nothing makes no request at all (requirement 6.2).
            expect(fake.requests, portal).toEqual([]);
            expect(hits).toEqual([]);
            seen.empty += 1;
            continue;
          }
          const metadata = fake.requests.filter((r) => !r.kind.endsWith(":search"));
          expect(metadata.map((r) => r.kind)).toEqual([SEARCH_METADATA[portal].kind]);
          for (const r of metadata) expect(names(r.url)).toEqual(SEARCH_METADATA[portal].parameters);
          const plan = buildSearchPlan(query, fake.kitTypes);
          if (plan === undefined) {
            // No node can hold: no search request and no hits.
            expect(searches, portal).toEqual([]);
            expect(hits).toEqual([]);
          } else {
            expect(searches, portal).toHaveLength(1);
            const references = new Set([...refColumnsOf(query.address), ...refColumnsOf(query.tradeName)]);
            for (const leaf of leaves(plan)) {
              // Every literal is the cleaned text, its first word or the rest, and names a reference column.
              expect(allowedValues.has(leaf.value), leaf.value).toBe(true);
              expect(references.has(leaf.column), leaf.column).toBe(true);
              if (leaf.op === "prefix") expect(fake.kitTypes[leaf.column]).toBe("text");
            }
            const conditions = SEARCH_REQUEST[portal]((searches[0] as FakeRequest).url, plan, query, fake);
            expect(conditions).not.toContain("\\");
            expectSafeLikePatterns(conditions);
            seen.searched += 1;
          }
          expectNothingForbiddenNamed(fake.requests);
          expect(fake.violations).toEqual([]);
        }
      }),
      RUNS,
    );
    // 200 runs make 600 portal searches.
    expect(seen.searched).toBeGreaterThan(150);
    expect(seen.empty).toBeGreaterThan(0);
  });

  it("places any row-condition values only inside literals that decode to them, with exactly the expected parameters", async () => {
    await fc.assert(
      fc.asyncProperty(rowCase, async ({ spec, set, where, pageSize }) => {
        const fakes = fakePortals({ table: spec.table });
        for (const portal of PORTALS) {
          const fake = fakes[portal];
          const query = rowQueryFor(set.byPortal[portal], where, pageSize);
          await collect(adapterFor(fake).fetchRows(fake.source, query));
          ROW_REQUESTS[portal](fake.requests, query, fake);
          expectNothingForbiddenNamed(fake.requests);
          expect(fake.violations).toEqual([]);
        }
      }),
      RUNS,
    );
  });

  it("refuses before any request, naming the column, a query that names a blocked field, a column that is not a plain identifier, or a condition outside its columns", async () => {
    await fc.assert(
      fc.asyncProperty(tableArb, mappingSetArb, corruptionArb, async (spec, set, corruption) => {
        const fakes = fakePortals({ table: spec.table });
        for (const portal of PORTALS) {
          const fake = fakes[portal];
          const adapter = adapterFor(fake);
          const { row, search, named } = corrupt(set.byPortal[portal], corruption);
          const error = await rejection(row !== undefined ? collect(adapter.fetchRows(fake.source, row)) : adapter.searchAddresses(fake.source, search as SearchQuery));
          expect(error).toBeInstanceOf(PortalError);
          const e = error as PortalError;
          expect({ code: e.code, attempts: e.attempts }, e.message).toEqual({ code: "invalid-query", attempts: 0 });
          expect(e.columns ?? [], e.message).toContain(named);
          expect(fake.requests, portal).toEqual([]);
        }
      }),
      RUNS,
    );
  });
});
