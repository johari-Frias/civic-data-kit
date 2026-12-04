/**
 * Property PA3: the same shape from every portal (design.md, "Correctness properties"; build-spec property 9).
 * Requirements 7.1 and 13.1 to 13.3. The same logical table is served by the three fake portals, which encode
 * values as their portals do (V18, V30, V32, V39, decision 19); `kit-core` reads every form (decision 20).
 * Nothing uses the network.
 */
import fc from "fast-check";
import { CivicRecordSchema, normaliseBatch, PlaceSchema, requestedColumns, type NormaliseResult, type RawRow } from "@civic-data-kit/core";
import type { Column } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { rowQueryFor } from "../src/queries";
import { allowedColumns } from "../src/rows";
import type { AdapterContext, Equals, PortalType } from "../src/types";
import { mappingSetArb, NOW, RUNS, tableArb } from "./arbitraries";
import { encodeArcgis, encodeCkan, encodeSocrata, fakePortals, kitTypeOf, type FakePortal, type LogicalColumn, type LogicalTable } from "./fake-portals";
import { collect } from "./recorded";

const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };
const PORTALS: PortalType[] = ["socrata", "ckan", "arcgis"];
const LOADED_AT = NOW.toISOString();

const adapterFor = (fake: FakePortal) => createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);

/** A value as each portal sends it; `null` and `undefined` mean it is left out or sent as null. */
const ENCODE: Record<PortalType, (column: LogicalColumn, value: string | number | null | undefined, timeZone: string) => unknown> = {
  socrata: (column, value) => encodeSocrata(column, value),
  ckan: encodeCkan,
  arcgis: encodeArcgis,
};

/** The rows the adapter should return: the query's columns of each matching row, valued as the portal sends them (requirement 13.3). */
function expectedRows(portal: PortalType, table: LogicalTable, columns: readonly string[], where: readonly Equals[]): RawRow[] {
  return table.rows
    .filter((row) => where.every((e) => row[e.column] === e.value))
    .map((row) => {
      const out: RawRow = {};
      for (const name of columns) {
        const column = table.columns.find((c) => c.name === name) as LogicalColumn;
        const value = ENCODE[portal](column, row[name], table.timezone);
        if (value !== null && value !== undefined) out[name] = value;
      }
      return out;
    });
}

interface Read {
  columns: Column[];
  rows: RawRow[];
  result: NormaliseResult;
}

const caseArb = fc.record({
  spec: tableArb,
  set: mappingSetArb,
  pageSize: fc.integer({ min: 1, max: 8 }),
  place: fc.option(fc.constantFrom("P1", "P2", "P3", "P4"), { nil: undefined }),
});

describe("Property PA3: the same shape from every portal", () => {
  it("gives the same column list, rows with the same keys, deep-equal records and places, and rejects with the same positions and reasons", async () => {
    // Runs that produced records and rejects, so that the comparison is not empty.
    let withRecords = 0;
    let withRejects = 0;
    await fc.assert(
      fc.asyncProperty(caseArb, async ({ spec, set, pageSize, place }) => {
        const { table } = spec;
        const fakes = fakePortals({ table });
        const reads = {} as Record<PortalType, Read>;
        for (const portal of PORTALS) {
          const fake = fakes[portal];
          const mapping = set.byPortal[portal];
          const where: Equals[] = place === undefined ? [] : [{ column: mapping.place.idField, value: place }];
          const query = rowQueryFor(mapping, where, pageSize);
          const adapter = adapterFor(fake);
          const columns = await adapter.listColumns(fake.source);
          const rows = (await collect(adapter.fetchRows(fake.source, query))).flat();
          // Each portal's values pass through as it sent them, apart from the column filter.
          expect(rows, portal).toEqual(expectedRows(portal, table, allowedColumns(requestedColumns(mapping), mapping.blockedFields), where));
          const result = normaliseBatch({ mapping, timezone: table.timezone, rows, loadedAt: LOADED_AT, now: NOW });
          for (const record of result.records) expect(CivicRecordSchema.safeParse(record).success, portal).toBe(true);
          for (const p of result.places) expect(PlaceSchema.safeParse(p).success, portal).toBe(true);
          reads[portal] = { columns, rows, result };
          expect(fake.violations).toEqual([]);
        }

        // The column list is the table's, in the kit's types and without the row identifier (requirement 7.1).
        const expectedColumns = table.columns.map((c) => ({ fieldName: c.name, name: c.label ?? c.name, dataTypeName: kitTypeOf(c) }));
        const socrata = reads.socrata;
        expect(socrata.columns).toEqual(expectedColumns);
        for (const portal of ["ckan", "arcgis"] as const) {
          const other = reads[portal];
          expect(other.columns, portal).toEqual(socrata.columns);
          expect(other.rows.map((r) => Object.keys(r).sort()), portal).toEqual(socrata.rows.map((r) => Object.keys(r).sort()));
          expect(other.result.records, portal).toEqual(socrata.result.records);
          expect(other.result.places, portal).toEqual(socrata.result.places);
          expect(other.result.rejects.map((r) => [r.position, r.reason]), portal).toEqual(socrata.result.rejects.map((r) => [r.position, r.reason]));
        }
        if (socrata.result.records.length > 0) withRecords += 1;
        if (socrata.result.rejects.length > 0) withRejects += 1;
      }),
      RUNS,
    );
    expect(withRecords).toBeGreaterThan(RUNS.numRuns / 4);
    expect(withRejects).toBeGreaterThan(RUNS.numRuns / 4);
  }, 60_000);
});
