/**
 * Properties RC1 and RC2 of the Bugfix spec `live-driver-row-count` (`.kiro/specs/live-driver-row-count/design.md`,
 * "Correctness properties"; requirements 2.2 to 2.7 and 3.1).
 *
 * RC1: for any portal type, table and behaviour of the count request, the live driver makes no count request, reads
 * the dataset live, and takes `sourceUpdatedAt` and `stale` from the portal's update time.
 * RC2: for any portal type, table and behaviour of the count and update-time requests, a failed count never drops the
 * update time, `rowCount` is given exactly when the count answered, and `{ rowCount: false }` makes no count request.
 *
 * Each case is served by one fake portal. A count that "never answers" ends only when its abort signal fires, with a
 * 25 ms timeout, so a read that waited for it would still end. Nothing uses the network.
 */
import fc from "fast-check";
import { isStale } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import { INTERACTIVE_RETRY } from "../src/http";
import { createLiveDriver } from "../src/live-driver";
import { memorySnapshotStore } from "../src/snapshot";
import type { AdapterContext, PortalType } from "../src/types";
import { mappingSetArb, PROPERTY_TIMEOUT_MS, RUNS, tableArbOf } from "./arbitraries";
import { fakeArcgis, fakeCkan, fakeSocrata, fakeUpdatedAt, type FakeOptions, type FakePortal, type FakeRequest, type Injection, type LogicalTable } from "./fake-portals";
import { testCity } from "./test-city";

const FAKES: Record<PortalType, (options: FakeOptions) => FakePortal> = { socrata: fakeSocrata, ckan: fakeCkan, arcgis: fakeArcgis };
const PLACE = "testcity:pid:P1";
const DAY_MS = 86_400_000;
const context: AdapterContext = { sleep: async () => undefined, random: () => 0, retry: { ...INTERACTIVE_RETRY, timeoutMs: 25 } };

type CountBehaviour = "answers" | "server-error" | "throttled" | "not-found" | "malformed" | "never-answers";
type UpdateBehaviour = "answers" | "server-error" | "not-found";
const COUNT_BEHAVIOURS: CountBehaviour[] = ["answers", "server-error", "throttled", "not-found", "malformed", "never-answers"];

/** The update-time request of each portal: Socrata's view document, CKAN's resource_show and ArcGIS's layer document. */
const UPDATE_KIND: Record<PortalType, string> = { socrata: "socrata:view", ckan: "ckan:resource", arcgis: "arcgis:layer" };

/** Whether a URL is a full-table count: `$select=count(*) AS n`, `datastore_search` with `fields=_id`, or `returnCountOnly`. */
function isCount(portal: PortalType, url: URL): boolean {
  const p = url.searchParams;
  if (portal === "socrata") return p.get("$select") === "count(*) AS n";
  if (portal === "ckan") return url.pathname.endsWith("/datastore_search") && p.get("limit") === "0" && p.get("fields") === "_id";
  return p.get("returnCountOnly") === "true";
}

/** Error answers in the shapes each portal documents (V17, V31, V40), as in PA8. */
const NOT_FOUND: Record<PortalType, Injection> = {
  socrata: { status: 404, body: { code: "dataset.missing", error: true, message: "fake: not found" } },
  ckan: { status: 404, body: { success: false, error: { __type: "Not Found Error", message: "fake: not found" } } },
  arcgis: { status: 200, body: { error: { code: 400, message: "fake: not found", details: ["The requested layer (layerId: 0) was not found."] } } },
};

function failure(behaviour: Exclude<CountBehaviour, "answers" | "never-answers">, portal: PortalType): Injection {
  switch (behaviour) {
    case "server-error":
      return { status: 500, text: "fake: busy" };
    case "throttled":
      return { status: 429, headers: { "retry-after": "999" }, text: "" };
    case "not-found":
      return NOT_FOUND[portal];
    case "malformed":
      return { malformed: true };
  }
}

/** One fake portal whose count and update-time requests behave as asked, and every URL requested through it. */
function portalFor(portal: PortalType, table: LogicalTable, count: CountBehaviour, update: UpdateBehaviour): { fake: FakePortal; fetch: typeof fetch; urls: URL[] } {
  const inject = (request: FakeRequest): Injection | undefined => {
    if (isCount(portal, request.url) && count !== "answers" && count !== "never-answers") return failure(count, portal);
    if (request.kind === UPDATE_KIND[portal] && update !== "answers") return failure(update, portal);
    return undefined;
  };
  const fake = FAKES[portal]({ table, inject });
  const urls: URL[] = [];
  const routed = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    urls.push(url);
    if (count === "never-answers" && isCount(portal, url)) {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }
    return fake.fetch(input, init);
  }) as typeof fetch;
  return { fake, fetch: routed, urls };
}

/** The endpoint of the update-time request, as a `PortalError` names it. */
function updateEndpoint(fake: FakePortal): string {
  const s = fake.source;
  if (s.portal === "socrata") return `https://${s.domain}/api/views/${s.id}.json`;
  if (s.portal === "ckan") return `${s.baseUrl}/api/3/action/resource_show`;
  return `${s.serviceUrl}/${s.layerId}`;
}

const tableWithPlace = tableArbOf({ minRows: 1, maxRows: 8 }).map((spec) => ({ ...spec.table, rows: spec.table.rows.map((row, i) => (i < 2 ? { ...row, place_id: "P1" } : row)) }));

async function outcome<T>(run: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await run };
  } catch (error) {
    return { ok: false, error };
  }
}

describe("Property RC1: the live driver never asks for the count and keeps the update time", () => {
  it("makes no count request, reads live, and takes sourceUpdatedAt and stale from the update time, whatever the count does", async () => {
    const seen = { stale: 0, fresh: 0, counts: new Set<CountBehaviour>() };
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          table: tableWithPlace,
          set: mappingSetArb,
          portal: fc.constantFrom<PortalType>("socrata", "ckan", "arcgis"),
          count: fc.constantFrom(...COUNT_BEHAVIOURS),
          ageMs: fc.integer({ min: 0, max: 30 * DAY_MS }),
        }),
        async ({ table, set, portal, count, ageMs }) => {
          const mapping = set.byPortal[portal];
          const { fake, fetch, urls } = portalFor(portal, table, count, "answers");
          const updatedAt = fakeUpdatedAt(fake.table);
          const now = new Date(Date.parse(updatedAt) + ageMs);
          const driver = createLiveDriver({ cities: [{ city: testCity({ timezone: table.timezone }), mappings: [mapping] }], snapshots: memorySnapshotStore([]), now: () => now, adapters: { ...context, fetch } });
          const result = await driver.readPlace({ city: "testcity", app: mapping.app, placeId: PLACE });
          if (!result.ok) throw new Error(JSON.stringify(result.problems));
          const state = result.value.datasets[0];
          const what = `${portal}, count ${count}: ${JSON.stringify(state)}`;
          expect(urls.filter((u) => isCount(portal, u)).map((u) => u.href), what).toEqual([]);
          expect(state?.read, what).toBe("live");
          expect(state?.problems, what).toEqual([]);
          expect(state?.sourceUpdatedAt, what).toBe(updatedAt);
          const stale = isStale({ sourceUpdatedAt: updatedAt, loadedAt: state?.loadedAt as string, now, staleAfterDays: mapping.freshness.staleAfterDays });
          expect(state?.stale, what).toBe(stale);
          expect(result.value.stale, what).toBe(stale);
          expect(fake.violations).toEqual([]);
          seen[stale ? "stale" : "fresh"] += 1;
          seen.counts.add(count);
        },
      ),
      RUNS,
    );
    // Each branch was taken: about a quarter of the ages pass the 7-day threshold, and every count behaviour was generated.
    expect(seen.stale).toBeGreaterThan(20);
    expect(seen.fresh).toBeGreaterThan(20);
    expect([...seen.counts].sort()).toEqual([...COUNT_BEHAVIOURS].sort());
  }, PROPERTY_TIMEOUT_MS);
});

describe("Property RC2: a failed count never drops the update time", () => {
  it("gives updatedAt whatever the count does, rowCount exactly when the count answered, no count request with rowCount false, and the update-time problem when that request fails", async () => {
    const seen = { kept: 0, counted: 0, rejected: 0, counts: new Set<CountBehaviour>() };
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          table: tableWithPlace,
          portal: fc.constantFrom<PortalType>("socrata", "ckan", "arcgis"),
          // The count answers in 3 of 8 cases, so that both branches are taken often.
          count: fc.constantFrom<CountBehaviour>("answers", "answers", ...COUNT_BEHAVIOURS),
          update: fc.constantFrom<UpdateBehaviour>("answers", "answers", "answers", "server-error", "not-found"),
        }),
        async ({ table, portal, count, update }) => {
          const { fake, fetch, urls } = portalFor(portal, table, count, update);
          const adapter = createAdapters({ ...context, fetch }).for(fake.source);
          const updatedAt = fakeUpdatedAt(fake.table);
          const what = `${portal}, count ${count}, update ${update}`;

          const withCount = await outcome(adapter.getDatasetMeta(fake.source));
          const before = urls.length;
          const without = await outcome(adapter.getDatasetMeta(fake.source, { rowCount: false }));
          expect(urls.slice(before).filter((u) => isCount(portal, u)).map((u) => u.href), what).toEqual([]);

          if (update === "answers") {
            const expected = count === "answers" ? { updatedAt, rowCount: table.rows.length } : { updatedAt };
            expect(withCount, what).toEqual({ ok: true, value: expected });
            expect(without, what).toEqual({ ok: true, value: { updatedAt } });
            seen[count === "answers" ? "counted" : "kept"] += 1;
          } else {
            const problem = { code: update, endpoint: updateEndpoint(fake) };
            for (const read of [withCount, without]) {
              expect(read.ok, what).toBe(false);
              const error = (read as { ok: false; error: unknown }).error;
              expect(error, what).toBeInstanceOf(PortalError);
              expect(error, what).toMatchObject(problem);
            }
            seen.rejected += 1;
          }
          expect(fake.violations).toEqual([]);
          seen.counts.add(count);
        },
      ),
      RUNS,
    );
    // Each branch was taken: in 200 runs about 75 kept the update time after a failed count, 45 counted, and 80 rejected.
    expect(seen.kept).toBeGreaterThan(40);
    expect(seen.counted).toBeGreaterThan(10);
    expect(seen.rejected).toBeGreaterThan(30);
    expect([...seen.counts].sort()).toEqual([...COUNT_BEHAVIOURS].sort());
  }, PROPERTY_TIMEOUT_MS);
});
