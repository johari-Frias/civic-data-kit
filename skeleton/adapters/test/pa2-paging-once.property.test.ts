/**
 * Property PA2: paging returns each row once (design.md, "Correctness properties"; build-spec property 7).
 * Requirements 5.1 to 5.5. Every read goes to a fake portal; nothing uses the network.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import type { AdapterContext, PortalType, RowQuery } from "../src/types";
import { BLOCKED_COLUMNS, RUNS, tableArbOf, type TableSpec } from "./arbitraries";
import { fakeArcgis, fakeCkan, fakeSocrata, type FakeOptions, type FakePortal, type FakeRequest, type FakeTable, type LogicalTable } from "./fake-portals";
import { collect, rejection } from "./recorded";

const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };
const PORTALS: PortalType[] = ["socrata", "ckan", "arcgis"];

/** A text column that numbers every logical row, so that a test can see each row once. */
const ROW_NO = "row_no";
const COLUMNS = ["event_date", "house", "place_id", ROW_NO, "score", "street"];

function numbered(spec: TableSpec): LogicalTable {
  return {
    timezone: spec.table.timezone,
    columns: [{ name: ROW_NO, kind: "text" }, ...spec.table.columns],
    rows: spec.table.rows.map((r, i) => ({ ...r, [ROW_NO]: `N${i + 1}` })),
  };
}

function rowQuery(filter: string | undefined, pageSize: number): RowQuery {
  return { columns: COLUMNS, blockedFields: [...BLOCKED_COLUMNS], where: filter === undefined ? [] : [{ column: "place_id", value: filter }], pageSize };
}

/** The row numbers of the matching rows of the table as it is now, in row-identifier order. */
function matching(table: FakeTable, filter: string | undefined): string[] {
  return table
    .rows()
    .filter((r) => filter === undefined || r.values.place_id === filter)
    .map((r) => String(r.values[ROW_NO]));
}

interface Caps {
  /** CKAN `rows_max`. */
  rowsMax: number;
  /** The ArcGIS layer's `maxRecordCount`. */
  maxRecordCount: number;
  /** Socrata responses without `Last-Modified`, so the read checks `rowsUpdatedAt` instead. */
  omitLastModified: boolean;
}

const capsArb: fc.Arbitrary<Caps> = fc.record({
  rowsMax: fc.oneof(fc.integer({ min: 1, max: 10 }), fc.constant(32_000)),
  maxRecordCount: fc.oneof(fc.integer({ min: 1, max: 10 }), fc.constant(1_000)),
  omitLastModified: fc.boolean(),
});

const pageSizeArb = fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 1, max: 8 }) }, { weight: 1, arbitrary: fc.integer({ min: 9, max: 50_000 }) });
const filterArb = fc.option(fc.constantFrom("P1", "P2", "P3", "P4", "P9"), { nil: undefined });

function fakeFor(portal: PortalType, table: LogicalTable, caps: Caps, options: Omit<FakeOptions, "table"> = {}): FakePortal {
  if (portal === "socrata") return fakeSocrata({ ...options, table, ...(caps.omitLastModified ? { omitLastModified: () => true } : {}) });
  if (portal === "ckan") return fakeCkan({ ...options, table, rowsMax: caps.rowsMax });
  return fakeArcgis({ ...options, table, maxRecordCount: caps.maxRecordCount });
}

/** The most rows one page may hold: the page size capped at the portal's maximum. */
function pageCap(portal: PortalType, pageSize: number, caps: Caps): number {
  if (portal === "socrata") return Math.min(pageSize, 50_000);
  if (portal === "ckan") return Math.min(pageSize, 32_000, caps.rowsMax);
  return Math.min(pageSize, caps.maxRecordCount);
}

/** The page size a row request asks for, and its offset. Undefined for requests that are not row pages. */
function pageRequest(r: FakeRequest): { size: number; offset: number } | undefined {
  const p = r.url.searchParams;
  if (r.kind === "socrata:rows") return { size: Number(p.get("$limit")), offset: Number(p.get("$offset")) };
  if (r.kind === "ckan:rows") return { size: Number(p.get("limit")), offset: Number(p.get("offset")) };
  if (r.kind === "arcgis:rows") return { size: Number(p.get("resultRecordCount")), offset: Number(p.get("resultOffset")) };
  return undefined;
}

/** The largest page each portal may be asked for (V1, V3, V20, V33). */
function requestCap(portal: PortalType, caps: Caps): number {
  return portal === "socrata" ? 50_000 : portal === "ckan" ? 32_000 : caps.maxRecordCount;
}

const adapterFor = (fake: FakePortal) => createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);

// ---------------------------------------------------------------- changes between requests

type Change = { at: number; op: "insert" | "remove" | "update"; pick: number; place: string };

const changeArb: fc.Arbitrary<Change> = fc.record({
  at: fc.integer({ min: 1, max: 14 }),
  op: fc.constantFrom("insert" as const, "remove" as const, "update" as const),
  pick: fc.nat({ max: 1_000 }),
  place: fc.constantFrom("P1", "P2", "P9"),
});

/**
 * Applies one change. An insert takes a free key below the largest one when there is one, so that it lands
 * among rows already read, and the next free key otherwise.
 */
function apply(table: FakeTable, change: Change, n: number): void {
  const rows = table.rows();
  if (change.op === "insert") {
    const keys = new Set(rows.map((r) => r.key));
    const top = rows.reduce((max, r) => Math.max(max, r.key), 0);
    const free = Array.from({ length: top }, (_, i) => i + 1).filter((k) => !keys.has(k));
    const key = free.length > 0 ? (free[change.pick % free.length] as number) : top + 1;
    table.insert({ [ROW_NO]: `X${n}`, place_id: change.place, street: "NEW STREET", event_date: "2026-01-02T10:00:00" }, key);
    return;
  }
  if (rows.length === 0) return;
  const row = rows[change.pick % rows.length] as (typeof rows)[number];
  if (change.op === "remove") table.remove(row.key);
  else table.update(row.key, { place_id: change.place });
}

// ---------------------------------------------------------------- the property

describe("Property PA2: paging returns each row once", () => {
  it("gives every matching row exactly once, in row-identifier order, in pages within the portal's cap, for any table, page size, cap and filter", async () => {
    await fc.assert(
      fc.asyncProperty(tableArbOf({ maxRows: 30 }), pageSizeArb, capsArb, filterArb, async (spec, pageSize, caps, filter) => {
        const table = numbered(spec);
        for (const portal of PORTALS) {
          const fake = fakeFor(portal, table, caps);
          const pages = await collect(adapterFor(fake).fetchRows(fake.source, rowQuery(filter, pageSize)));
          const rows = pages.flat();
          expect(rows.map((r) => r[ROW_NO]), portal).toEqual(matching(fake.table, filter));
          for (const page of pages) expect(page.length).toBeLessThanOrEqual(pageCap(portal, pageSize, caps));
          for (const row of rows) for (const key of Object.keys(row)) expect(COLUMNS).toContain(key);
          for (const r of fake.requests) {
            const page = pageRequest(r);
            if (page !== undefined) expect(page.size).toBeLessThanOrEqual(requestCap(portal, caps));
          }
          expect(fake.violations).toEqual([]);
        }
      }),
      RUNS,
    );
  });

  it("with changes between requests, fails with data-changed or returns every matching row of one dataset version exactly once", async () => {
    // Reads that stopped with data-changed, and reads that completed after a change, so that neither branch is empty.
    const seen = { changed: 0, completed: 0 };
    const changes = fc.array(changeArb, { minLength: 1, maxLength: 4 });
    const gaps = fc.array(fc.nat({ max: 1_000 }), { maxLength: 3 });
    await fc.assert(
      fc.asyncProperty(tableArbOf({ maxRows: 30 }), fc.integer({ min: 1, max: 6 }), capsArb, filterArb, changes, gaps, async (spec, pageSize, caps, filter, planned, removed) => {
        const table = numbered(spec);
        for (const portal of PORTALS) {
          // Every version of the table, as the matching row numbers. The first is the table when the read starts.
          const versions: string[][] = [];
          const applied: Change[] = [];
          const fake = fakeFor(portal, table, caps, {
            beforeRequest: (request, t) => {
              for (const change of planned.filter((c) => c.at === request.n)) {
                apply(t, change, request.n);
                applied.push(change);
                versions.push(matching(t, filter));
              }
            },
          });
          // Free some keys before the read, so that later inserts can land among rows already read.
          for (const pick of removed) {
            const rows = fake.table.rows();
            if (rows.length > 0) fake.table.remove((rows[pick % rows.length] as (typeof rows)[number]).key);
          }
          versions.push(matching(fake.table, filter));

          let rows: unknown[] | undefined;
          let error: unknown;
          try {
            rows = (await collect(adapterFor(fake).fetchRows(fake.source, rowQuery(filter, pageSize)))).flat();
          } catch (e) {
            error = e;
          }
          if (error !== undefined) {
            expect(error, portal).toBeInstanceOf(PortalError);
            expect((error as PortalError).code, `${portal}: ${(error as PortalError).message}`).toBe("data-changed");
            // A change before the first response is not a change during the read.
            expect(applied.some((c) => c.at >= 2), portal).toBe(true);
            seen.changed += 1;
          } else {
            const read = (rows as Array<Record<string, unknown>>).map((r) => r[ROW_NO]);
            expect(versions, portal).toContainEqual(read);
            if (applied.length === 0) expect(read).toEqual(versions[0]);
            else seen.completed += 1;
          }
          expect(fake.violations).toEqual([]);
        }
      }),
      RUNS,
    );
    // 200 runs make 600 portal reads.
    expect(seen.changed).toBeGreaterThan(10);
    expect(seen.completed).toBeGreaterThan(50);
  });

  it("with a repeated row identifier injected into a page, fails with paging-inconsistent", async () => {
    const injection = fc.oneof(fc.integer({ min: 1, max: 5 }).map((shift) => ({ shift })), fc.constant({ repeatInPage: true as const }));
    await fc.assert(
      fc.asyncProperty(tableArbOf({ minRows: 12, maxRows: 30 }), fc.integer({ min: 1, max: 5 }), capsArb, injection, async (spec, pageSize, caps, inject) => {
        const table = numbered(spec);
        for (const portal of PORTALS) {
          let injected = false;
          const fake = fakeFor(portal, table, caps, {
            // The first page request after the first page: a shift repeats rows already read; a repetition repeats a row of the page.
            inject: (request) => {
              const page = pageRequest(request);
              if (injected || page === undefined || page.offset === 0) return undefined;
              injected = true;
              return "shift" in inject ? { shift: -Math.min(inject.shift, page.offset) } : inject;
            },
          });
          const error = await rejection(collect(adapterFor(fake).fetchRows(fake.source, rowQuery(undefined, pageSize))));
          expect(injected, portal).toBe(true);
          expect(error, portal).toBeInstanceOf(PortalError);
          expect((error as PortalError).code, `${portal}: ${(error as PortalError).message}`).toBe("paging-inconsistent");
          expect(fake.violations).toEqual([]);
        }
      }),
      RUNS,
    );
  });
});
