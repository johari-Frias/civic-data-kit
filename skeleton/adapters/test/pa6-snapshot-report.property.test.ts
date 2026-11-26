/**
 * Property PA6: a snapshot gives the same report (design.md, "Correctness properties"). Requirements 10.1, 10.3, 11.1
 * and 11.6. For any table and place, served by each fake portal, the rows a live read returned, saved with
 * `buildSnapshot` and `serialiseSnapshot` and read back through the live driver with the portal down, give the same
 * records and place as the live read, when `takenAt` equals the live load time. Serialising twice gives the same bytes.
 *
 * The place is one of the mapping's own scheme (P1 to P5, of which P5 is never in the table) or, when the table has
 * one, an `addr:` place read through the `match` values its search hit gives. A snapshot of scope `places` holds the
 * rows of the place's read; one of scope `all` holds every row of the table. Nothing uses the network.
 */
import fc from "fast-check";
import { normaliseBatch, type Mapping, type RawRow } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { createLiveDriver, type LiveCity } from "../src/live-driver";
import { rowQueryFor } from "../src/queries";
import { buildSnapshot, memorySnapshotStore, serialiseSnapshot, snapshotFileName, type Snapshot } from "../src/snapshot";
import type { AdapterContext, Equals, PortalType } from "../src/types";
import { mappingSetArb, NOW, PROPERTY_TIMEOUT_MS, RUNS, tableArb } from "./arbitraries";
import { fakeArcgis, fakeCkan, fakeSocrata, type FakeOptions, type FakePortal } from "./fake-portals";
import { collect } from "./recorded";
import { testCity } from "./test-city";

const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };
const FAKES: Record<PortalType, (options: FakeOptions) => FakePortal> = { socrata: fakeSocrata, ckan: fakeCkan, arcgis: fakeArcgis };

/** A portal that does not respond. */
const down = (async () => {
  throw new TypeError("fake: the portal does not respond");
}) as typeof fetch;

/**
 * The `match` conditions of the first row that has no place identifier and gives the place: an `Equals` for each
 * present column of the address, locality and postcode references, as the live driver's search gives them.
 */
function addrMatch(mapping: Mapping, rows: readonly RawRow[], placeId: string, timezone: string): Equals[] | undefined {
  for (const row of rows) {
    const place = normaliseBatch({ mapping, timezone, rows: [row], loadedAt: NOW.toISOString(), now: NOW }).places[0];
    if (place?.placeId !== placeId) continue;
    const refs = [mapping.fields.address, mapping.fields.locality, mapping.fields.postcode].flatMap((ref) => (ref === undefined ? [] : typeof ref === "string" ? [ref] : "join" in ref ? ref.join : ref.first));
    const conditions: Equals[] = [];
    for (const column of [...new Set(refs)]) {
      const value = row[column];
      if (typeof value === "string" ? value.trim() === "" : typeof value !== "number") continue;
      const text = String(value);
      if (/[\u0000-\u001F\u007F]/.test(text) || [...text].length > 200) return undefined;
      conditions.push({ column, value: text });
    }
    return conditions.length === 0 ? undefined : conditions;
  }
  return undefined;
}

/** Text columns whose values identify a place. */
const PLACE_TEXT_COLUMNS = ["place_id", "house", "street", "boro", "zip"];

/**
 * Tables in which some text values of the place columns carry spaces before or after them, as portal data often does.
 * The place IDs the normaliser builds are trimmed, but a portal compares a condition with the text as stored.
 */
const paddedTableArb = fc.tuple(tableArb, fc.array(fc.tuple(fc.nat(), fc.constantFrom(...PLACE_TEXT_COLUMNS), fc.constantFrom(" ", "  ", "\u00A0")), { maxLength: 6 })).map(([spec, pads]) => {
  const rows = spec.table.rows.map((r) => ({ ...r }));
  for (const [n, column, pad] of pads) {
    const row = rows[n % Math.max(1, rows.length)];
    const value = row?.[column];
    if (row !== undefined && typeof value === "string") row[column] = n % 2 === 0 ? `${value}${pad}` : `${pad}${value}`;
  }
  return { ...spec, table: { ...spec.table, rows } };
});

const caseArb = fc.record({
  spec: paddedTableArb,
  set: mappingSetArb,
  portal: fc.constantFrom<PortalType>("socrata", "ckan", "arcgis"),
  place: fc.oneof({ weight: 3, arbitrary: fc.constantFrom("P1", "P2", "P3", "P4", "P5") }, { weight: 2, arbitrary: fc.nat().map((n) => ({ addr: n })) }),
  scope: fc.constantFrom("all" as const, "places" as const),
});

describe("Property PA6: a snapshot gives the same report", () => {
  it("gives the same records, place, rejects and summary from the snapshot as from the live read, and the same bytes every time it is serialised", async () => {
    const seen = { records: 0, addr: 0, all: 0 };
    await fc.assert(
      fc.asyncProperty(caseArb, async ({ spec, set, portal, place, scope }) => {
        const { table } = spec;
        const mapping = set.byPortal[portal];
        const city = testCity({ timezone: table.timezone });
        const live: LiveCity = { city, mappings: [mapping] };
        const fake = FAKES[portal]({ table });
        const adapter = createAdapters({ ...quiet, fetch: fake.fetch }).for(fake.source);
        const allRows = (await collect(adapter.fetchRows(fake.source, rowQueryFor(mapping, [])))).flat();

        // The place, and the conditions its read uses.
        let placeId = `testcity:pid:${typeof place === "string" ? place : "P1"}`;
        let conditions: Equals[] = [{ column: mapping.place.idField, value: typeof place === "string" ? place : "P1" }];
        let match: Record<string, Equals[]> | undefined;
        if (typeof place !== "string") {
          const addrIds = [...new Set(normaliseBatch({ mapping, timezone: table.timezone, rows: allRows, loadedAt: NOW.toISOString(), now: NOW }).places.map((p) => p.placeId).filter((id) => id.startsWith("testcity:addr:")))];
          const chosen = addrIds[place.addr % Math.max(1, addrIds.length)];
          const found = chosen === undefined ? undefined : addrMatch(mapping, allRows, chosen, table.timezone);
          if (chosen !== undefined && found !== undefined) {
            placeId = chosen;
            conditions = found;
            match = { [mapping.datasetKey]: found };
            seen.addr += 1;
          }
        }
        const input = { city: "testcity", app: mapping.app, placeId, ...(match === undefined ? {} : { match }) };

        // The live read.
        const liveDriver = createLiveDriver({ cities: [live], snapshots: memorySnapshotStore([]), now: () => NOW, adapters: { ...quiet, fetch: fake.fetch } });
        const first = await liveDriver.readPlace(input);
        if (!first.ok) throw new Error(JSON.stringify(first.problems));
        const liveReport = first.value;
        const state = liveReport.datasets[0];
        expect(state?.read).toBe("live");
        const loadedAt = state?.loadedAt as string;

        // The snapshot of the rows the live read returned.
        const rows = scope === "all" ? allRows : (await collect(adapter.fetchRows(fake.source, rowQueryFor(mapping, conditions)))).flat();
        const columns = await adapter.listColumns(fake.source);
        const meta = await adapter.getDatasetMeta(fake.source);
        const built = buildSnapshot({ mapping, columns, takenAt: loadedAt, sourceUpdatedAt: meta.updatedAt, scope: scope === "all" ? { kind: "all" } : { kind: "places", placeIds: [placeId] }, rows });
        if (!built.ok) throw new Error(JSON.stringify(built.problems));
        const text = serialiseSnapshot(built.value);
        expect(serialiseSnapshot(built.value)).toBe(text);
        const parsed = JSON.parse(text) as Snapshot;
        expect(serialiseSnapshot(parsed)).toBe(text);
        expect(parsed).toEqual(built.value);

        // Read back with the portal down.
        const store = memorySnapshotStore([{ city: "testcity", name: snapshotFileName(mapping.datasetKey, loadedAt), json: parsed }]);
        const snapshotDriver = createLiveDriver({ cities: [live], snapshots: store, now: () => NOW, adapters: { ...quiet, fetch: down } });
        const second = await snapshotDriver.readPlace(input);
        if (!second.ok) throw new Error(JSON.stringify(second.problems));
        const fromSnapshot = second.value;
        expect(fromSnapshot.datasets[0]).toMatchObject({ read: "snapshot", covered: true, snapshotTakenAt: loadedAt, loadedAt });
        expect(fromSnapshot.records).toEqual(liveReport.records);
        expect(fromSnapshot.place).toEqual(liveReport.place);
        expect(fromSnapshot.rejects).toEqual(liveReport.rejects);
        expect(fromSnapshot.summary).toEqual(liveReport.summary);
        expect(fromSnapshot.questions).toEqual(liveReport.questions);
        expect(fake.violations).toEqual([]);
        if (liveReport.records.length > 0) seen.records += 1;
        if (scope === "all") seen.all += 1;
      }),
      RUNS,
    );
    // Each branch was taken: in 200 runs, about 50 to 65 reads gave records, 30 to 50 read an addr: place and about 100 used scope all.
    expect(seen.records).toBeGreaterThan(20);
    expect(seen.addr).toBeGreaterThan(10);
    expect(seen.all).toBeGreaterThan(60);
    // 200 runs against the fake portals take several seconds while the whole suite runs in parallel.
  }, PROPERTY_TIMEOUT_MS);
});
