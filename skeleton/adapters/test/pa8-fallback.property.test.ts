/**
 * Property PA8: fallback is total and honest (design.md, "Correctness properties"). Requirements 9.5 to 9.8, 10.1,
 * 10.4 and 10.6. For any combination of dataset outcomes (success, each portal problem, a drifted column list, a
 * `data-changed` read once or every time, a dataset of another scheme) and snapshot states (none, invalid,
 * incompatible, scope `all`, scope `places` with or without the place, and several of these at once), each dataset
 * ends with exactly one `read` value; `covered` is true exactly when the dataset was read live or from a snapshot
 * that covers the place; `complete` is true exactly when every dataset is covered; no record comes from a dataset that
 * is not covered; and `snapshotTakenAt` is set exactly when `read` is `snapshot`.
 *
 * Each dataset is served by its own fake portal, one of each type. CKAN and ArcGIS serve one row per page, so that a
 * read takes several pages and a change between them stops it with `data-changed`. Nothing uses the network.
 */
import fc from "fast-check";
import { parseMapping, type Mapping } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { INTERACTIVE_RETRY } from "../src/http";
import { createLiveDriver } from "../src/live-driver";
import { buildSnapshot, memorySnapshotStore, serialiseSnapshot, snapshotFileName, type SnapshotFile } from "../src/snapshot";
import type { PortalType } from "../src/types";
import { mappingSetArb, NOW, PROPERTY_TIMEOUT_MS, RUNS, tableArbOf } from "./arbitraries";
import { fakeArcgis, fakeCkan, fakeSocrata, kitTypeOf, type FakePortal, type FakeRequest, type FakeTable, type Injection, type LogicalTable, type StoredRow } from "./fake-portals";
import { testCity } from "./test-city";

const KEYS = ["alpha", "bravo", "charlie"] as const;
const PLACE = "testcity:pid:P1";
const ORIGINS: Record<PortalType, string> = { socrata: "https://data.example.org", ckan: "https://ckan.example.org", arcgis: "https://services.example.org" };

type Outcome =
  | "success"
  | "meta-fails"
  | "unreachable"
  | "timeout"
  | "throttled"
  | "server-error"
  | "not-found"
  | "rejected-query"
  | "malformed"
  | "paging-inconsistent"
  | "drift"
  | "unsupported"
  | "data-changed-once"
  | "data-changed-always"
  | "other-scheme";

const COMMON: Outcome[] = ["success", "meta-fails", "unreachable", "timeout", "throttled", "server-error", "not-found", "rejected-query", "malformed", "paging-inconsistent", "drift", "other-scheme"];
/** Socrata pages hold up to 1 000 rows here, so a read is one page and cannot see a change between pages. */
const OUTCOMES: Record<PortalType, Outcome[]> = {
  socrata: COMMON,
  ckan: [...COMMON, "data-changed-once", "data-changed-always"],
  arcgis: [...COMMON, "unsupported", "data-changed-once", "data-changed-always"],
};

/** The problem each failing outcome reports. */
const PROBLEM: Partial<Record<Outcome, string>> = {
  "meta-fails": "server-error",
  unreachable: "unreachable",
  timeout: "timeout",
  throttled: "throttled",
  "server-error": "server-error",
  "not-found": "not-found",
  "rejected-query": "rejected-query",
  malformed: "malformed",
  "paging-inconsistent": "paging-inconsistent",
  drift: "schema-drift",
  unsupported: "unsupported",
  "data-changed-always": "data-changed",
};
const READ_LIVE = new Set<Outcome>(["success", "meta-fails", "data-changed-once"]);

type SnapshotKind = "all" | "places-with" | "places-without" | "incompatible" | "invalid";
const USABLE = new Set<SnapshotKind>(["all", "places-with", "places-without"]);

/** Error answers in the shapes each portal documents (V17, V31, V40). */
const NOT_FOUND: Record<PortalType, Injection> = {
  socrata: { status: 404, body: { code: "dataset.missing", error: true, message: "fake: not found" } },
  ckan: { status: 404, body: { success: false, error: { __type: "Not Found Error", message: "fake: not found" } } },
  arcgis: { status: 200, body: { error: { code: 400, message: "fake: not found", details: ["The requested layer (layerId: 0) was not found."] } } },
};

/** `ordinal` counts the dataset's requests of `request.kind`, from 1. */
function injectionFor(outcome: Outcome, portal: PortalType, request: FakeRequest, ordinal: number): Injection | undefined {
  switch (outcome) {
    case "throttled":
      return { status: 429, headers: { "retry-after": "999" }, text: "" };
    case "server-error":
      return { status: 500, text: "fake: busy" };
    case "not-found":
      return NOT_FOUND[portal];
    case "rejected-query":
      return { status: 403, body: { message: "fake: forbidden" } };
    case "malformed":
      return { malformed: true };
    case "paging-inconsistent":
      return request.kind.endsWith(":rows") ? { repeatInPage: true } : undefined;
    case "meta-fails": {
      // The update-time requests of the driver's metadata read, which asks for no row count (Bugfix live-driver-row-count),
      // on each of its attempts: every Socrata view document, the first CKAN resource_show requests, and the ArcGIS layer
      // documents after the column list's. The row read's later version checks answer.
      const attempts = INTERACTIVE_RETRY.maxAttempts;
      const meta = request.kind === "socrata:view" || (request.kind === "ckan:resource" && ordinal <= attempts) || (request.kind === "arcgis:layer" && ordinal > 1 && ordinal <= 1 + attempts);
      return meta ? { status: 500, text: "fake: busy" } : undefined;
    }
    default:
      return undefined;
  }
}

const datasetArb = (portal: PortalType) =>
  fc.record({
    portal: fc.constant(portal),
    outcome: fc.constantFrom(...OUTCOMES[portal]),
    snapshots: fc.uniqueArray(fc.constantFrom<SnapshotKind>("all", "places-with", "places-without", "incompatible", "invalid"), { maxLength: 3 }),
  });

const caseArb = fc
  .record({ spec: tableArbOf({ minRows: 2, maxRows: 10 }), set: mappingSetArb, portals: fc.subarray<PortalType>(["socrata", "ckan", "arcgis"], { minLength: 1 }) })
  .chain((r) => fc.tuple(fc.constant(r), fc.tuple(...r.portals.map(datasetArb))));

function reparse(json: unknown): Mapping {
  const parsed = parseMapping(json);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.value;
}

describe("Property PA8: fallback is total and honest", () => {
  it("gives each dataset one read value, covers exactly the datasets read live or from a snapshot that holds the place, and reports nothing from a dataset that does not cover it", async () => {
    const seen = { live: 0, snapshotCovered: 0, snapshotNotCovered: 0, none: 0, notJoined: 0, complete: 0, incomplete: 0, timeout: 0, dataChangedOnce: 0 };
    await fc.assert(
      fc.asyncProperty(caseArb, async ([{ spec, set }, datasets]) => {
        const rows = spec.table.rows.map((row, i) => (i < 2 ? { ...row, place_id: "P1" } : row));
        const table: LogicalTable = { ...spec.table, rows };
        const fullColumns = table.columns.map((c) => ({ fieldName: c.name, name: c.label ?? c.name, dataTypeName: kitTypeOf(c) }));
        const city = testCity({ timezone: table.timezone });
        const files: Array<SnapshotFile & { city: string }> = [];
        const fakes = new Map<PortalType, FakePortal>();
        const mappings: Mapping[] = [];

        datasets.forEach((d, i) => {
          const key = KEYS[i] as string;
          const base = set.byPortal[d.portal];
          const mapping = reparse({ ...base, datasetKey: key, place: d.outcome === "other-scheme" ? { idScheme: "qid", idField: "place_id" } : base.place });
          mappings.push(mapping);
          const served: LogicalTable =
            d.outcome === "drift" ? { ...table, columns: table.columns.filter((c) => c.name !== "cat"), rows: table.rows.map(({ cat: _cat, ...r }) => r) } : table;
          let changes = 0;
          const limit = d.outcome === "data-changed-once" ? 1 : d.outcome === "data-changed-always" ? Number.POSITIVE_INFINITY : 0;
          const beforeRequest = (request: FakeRequest, t: FakeTable): void => {
            const offset = request.url.searchParams.get(request.kind === "ckan:rows" ? "offset" : "resultOffset");
            if (request.kind.endsWith(":rows") && offset === "1" && changes < limit) {
              changes += 1;
              t.update((t.rows()[0] as StoredRow).key, {});
            }
          };
          const kinds = new Map<string, number>();
          const inject = (request: FakeRequest) => {
            const ordinal = (kinds.get(request.kind) ?? 0) + 1;
            kinds.set(request.kind, ordinal);
            return injectionFor(d.outcome, d.portal, request, ordinal);
          };
          const fake =
            d.portal === "socrata"
              ? fakeSocrata({ table: served, inject })
              : d.portal === "ckan"
                ? fakeCkan({ table: served, rowsMax: 1, inject, beforeRequest })
                : fakeArcgis({ table: served, maxRecordCount: 1, inject, beforeRequest, ...(d.outcome === "unsupported" ? { timeReference: "omit" } : {}) });
          fakes.set(d.portal, fake);

          d.snapshots.forEach((kind, j) => {
            const takenAt = new Date(Date.UTC(2026, 10, 10 + j, 6)).toISOString();
            const name = snapshotFileName(key, takenAt);
            if (kind === "invalid") {
              files.push({ city: "testcity", name, json: { snapshotVersion: 1, city: "testcity" } });
              return;
            }
            const from = kind === "incompatible" ? reparse({ ...mapping, source: { ...mapping.source, landingUrl: "https://data.example.org/d/elsewhere" } }) : mapping;
            const scope = kind === "places-with" ? { kind: "places" as const, placeIds: [PLACE, "testcity:pid:P2"] } : kind === "places-without" ? { kind: "places" as const, placeIds: ["testcity:pid:P2"] } : { kind: "all" as const };
            const built = buildSnapshot({ mapping: from, columns: fullColumns, takenAt, scope, rows: table.rows });
            if (!built.ok) throw new Error(JSON.stringify(built.problems));
            files.push({ city: "testcity", name, json: JSON.parse(serialiseSnapshot(built.value)) as unknown });
          });
        });

        const routed = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
          const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
          const d = datasets.find((x) => ORIGINS[x.portal] === url.origin);
          const fake = d === undefined ? undefined : fakes.get(d.portal);
          if (d === undefined || fake === undefined) throw new TypeError(`no fake portal answers on ${url.origin}`);
          if (d.outcome === "unreachable") throw new TypeError("fake: the portal does not respond");
          if (d.outcome === "timeout") {
            return new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
            });
          }
          return fake.fetch(input, init);
        }) as typeof fetch;

        const driver = createLiveDriver({
          cities: [{ city, mappings }],
          snapshots: memorySnapshotStore(files),
          now: () => NOW,
          adapters: { fetch: routed, sleep: async () => undefined, random: () => 0, retry: { ...INTERACTIVE_RETRY, timeoutMs: 25 } },
        });
        const result = await driver.readPlace({ city: "testcity", app: mappings[0]?.app as "lease-check", placeId: PLACE });
        if (!result.ok) throw new Error(JSON.stringify(result.problems));
        const report = result.value;

        expect(report.datasets.map((s) => s.datasetKey)).toEqual(KEYS.slice(0, datasets.length));
        const coveredKeys = new Set<string>();
        report.datasets.forEach((state, i) => {
          const d = datasets[i] as (typeof datasets)[number];
          const what = `${state.datasetKey} (${d.portal}, ${d.outcome}, snapshots ${d.snapshots.join(" ") || "none"}): ${JSON.stringify(state.problems)}`;
          expect(["live", "snapshot", "none"], what).toContain(state.read);
          // The model: live, not joined, or the newest usable snapshot, which covers the place unless it lists other places.
          const usable = d.snapshots.map((kind, j) => ({ kind, j })).filter((s) => USABLE.has(s.kind));
          const newest = usable[usable.length - 1];
          const expected =
            d.outcome === "other-scheme"
              ? { read: "none", covered: false }
              : READ_LIVE.has(d.outcome)
                ? { read: "live", covered: true }
                : newest === undefined
                  ? { read: "none", covered: false }
                  : { read: "snapshot", covered: newest.kind !== "places-without" };
          expect({ read: state.read, covered: state.covered }, what).toEqual(expected);
          expect(state.covered, what).toBe(state.read === "live" || (state.read === "snapshot" && !state.problems.some((p) => p.code === "not-in-snapshot")));
          expect(state.snapshotTakenAt !== undefined, what).toBe(state.read === "snapshot");
          if (state.read === "snapshot" && newest !== undefined) expect(state.snapshotTakenAt, what).toBe(new Date(Date.UTC(2026, 10, 10 + newest.j, 6)).toISOString());
          const problem = PROBLEM[d.outcome];
          if (problem !== undefined) expect(state.problems.map((p) => p.code), what).toContain(problem);
          if (d.outcome === "other-scheme") {
            expect(state.problems.map((p) => p.code), what).toEqual(["not-joined"]);
            expect(fakes.get(d.portal)?.requests, what).toEqual([]);
          }
          if (state.read === "none" && d.outcome !== "other-scheme") expect(state.problems.map((p) => p.code), what).toContain("no-snapshot");
          for (const kind of d.snapshots) {
            const refusals = state.problems.filter((p) => p.code === (kind === "invalid" ? "snapshot-invalid" : "snapshot-incompatible"));
            if ((kind === "invalid" || kind === "incompatible") && !READ_LIVE.has(d.outcome) && d.outcome !== "other-scheme") expect(refusals, what).toHaveLength(1);
          }
          if (state.covered) coveredKeys.add(state.datasetKey);
          if (state.read === "live") seen.live += 1;
          else if (state.read === "snapshot") seen[state.covered ? "snapshotCovered" : "snapshotNotCovered"] += 1;
          else if (d.outcome === "other-scheme") seen.notJoined += 1;
          else seen.none += 1;
          if (d.outcome === "timeout") seen.timeout += 1;
          if (d.outcome === "data-changed-once") seen.dataChangedOnce += 1;
        });

        expect(report.complete).toBe(report.datasets.every((s) => s.covered && !s.problems.some((p) => p.code === "address-spelling")));
        for (const record of report.records) {
          expect(coveredKeys.has(record.datasetKey), record.id).toBe(true);
          expect(record.placeId).toBe(PLACE);
        }
        for (const reject of report.rejects) expect(coveredKeys.has(reject.datasetKey), reject.detail).toBe(true);
        expect(report.summary !== undefined).toBe(coveredKeys.size > 0);
        expect(report.stale).toBe(report.datasets.some((s) => s.covered && s.stale));
        for (const fake of fakes.values()) expect(fake.violations).toEqual([]);
        seen[report.complete ? "complete" : "incomplete"] += 1;
      }),
      RUNS,
    );
    expect(seen.live).toBeGreaterThan(30);
    expect(seen.snapshotCovered).toBeGreaterThan(30);
    expect(seen.snapshotNotCovered).toBeGreaterThan(10);
    expect(seen.none).toBeGreaterThan(30);
    expect(seen.notJoined).toBeGreaterThan(10);
    expect(seen.complete).toBeGreaterThan(20);
    expect(seen.incomplete).toBeGreaterThan(20);
    expect(seen.timeout).toBeGreaterThan(5);
    expect(seen.dataChangedOnce).toBeGreaterThan(5);
    // 200 runs against the fake portals take several seconds while the whole suite runs in parallel.
  }, PROPERTY_TIMEOUT_MS);
});
