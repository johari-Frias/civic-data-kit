/**
 * Arbitrary place reports for the report properties (KU3 to KU6, KU9), built on the real mappings of each app's
 * cities, so dataset names and landing links come from the city files. Records are generated, not taken from any
 * reference screen.
 */
import type { DatasetState, LiveCity, PlaceReport } from "@civic-data-kit/adapters";
import { RECORD_KINDS, SEVERITIES, STATUSES, summarise, type CivicRecord, type Place } from "@civic-data-kit/core";
import fc from "fast-check";
import { loadAppBundles } from "../../server";
import { liveCitiesOf, type CityBundleJson } from "../../src/screens/data";

export const RUNS = { numRuns: 200 } as const;

export function citiesOf(app: "lease-check" | "inspection-finder"): { bundles: CityBundleJson[]; cities: LiveCity[] } {
  const bundles = loadAppBundles(app);
  return { bundles, cities: liveCitiesOf(bundles) };
}

const MIN_MS = Date.parse("2020-01-01T00:00:00Z");
const MAX_MS = Date.parse("2026-12-01T00:00:00Z");
export const instantArb = fc.integer({ min: MIN_MS, max: MAX_MS }).map((ms) => new Date(ms).toISOString());
const dayArb = fc.integer({ min: 0, max: 2500 }).map((d) => new Date(Date.parse("2019-01-01T00:00:00Z") + d * 86_400_000).toISOString().slice(0, 10));
/** Plain words only, so a value never looks like markup or a placeholder. */
const wordsArb = fc.stringMatching(/^[A-Z][a-z]{2,8}( [a-z]{2,8}){0,4}$/);

export function recordArb(city: LiveCity, placeId: string, datasetKeys: readonly string[], id: string): fc.Arbitrary<CivicRecord> {
  return fc
    .record(
      {
        datasetKey: fc.constantFrom(...datasetKeys),
        kind: fc.constantFrom(...RECORD_KINDS),
        eventDate: dayArb,
        status: fc.constantFrom(...STATUSES),
        severity: fc.constantFrom(...SEVERITIES),
        sourceSeverityLabel: fc.constantFrom("A", "B", "C", "Critical"),
        category: wordsArb,
        description: wordsArb,
        loadedAt: instantArb,
      },
      { requiredKeys: ["datasetKey", "kind", "eventDate", "status", "severity", "loadedAt"] },
    )
    .map((r) => ({ ...r, id, city: city.city.key, placeId, sourceUrl: `https://records.example.org/${encodeURIComponent(id)}` }));
}

export interface ReportCase {
  city: LiveCity;
  report: PlaceReport;
}

const problemArb = fc.constantFrom("timeout", "address-spelling", "not-in-snapshot") as fc.Arbitrary<"timeout" | "address-spelling" | "not-in-snapshot">;

function stateArb(datasetKey: string): fc.Arbitrary<DatasetState> {
  return fc
    .record({
      read: fc.constantFrom("live", "snapshot", "none") as fc.Arbitrary<"live" | "snapshot" | "none">,
      covered: fc.boolean(),
      loadedAt: instantArb,
      sourceUpdatedAt: fc.option(instantArb, { nil: undefined }),
      stale: fc.boolean(),
      problems: fc.uniqueArray(problemArb, { maxLength: 2 }),
    })
    .map(({ read, covered, loadedAt, sourceUpdatedAt, stale, problems }) => {
      if (read === "none") return { datasetKey, read, covered: false, stale: false, problems: problems.filter((p) => p !== "address-spelling").map((code) => ({ code, message: code })) };
      // A live read always covers the place; address spelling is noted only on a dataset that covers it (live driver).
      const isCovered = read === "live" ? true : covered;
      const codes = isCovered ? problems : problems.filter((p) => p !== "address-spelling");
      const state: DatasetState = { datasetKey, read, covered: isCovered, loadedAt, stale, problems: codes.map((code) => ({ code, message: code })) };
      if (sourceUpdatedAt !== undefined) state.sourceUpdatedAt = sourceUpdatedAt;
      if (read === "snapshot") state.snapshotTakenAt = loadedAt;
      return state;
    });
}

/** A report as the live driver builds one: records only from covered datasets, the summary, `stale` and `complete` from the states. */
export function reportArb(cities: readonly LiveCity[], options: { records?: "any" | "none" | "some" } = {}): fc.Arbitrary<ReportCase> {
  return fc.constantFrom(...cities).chain((city) => {
    const keys = city.mappings.map((m) => m.datasetKey).sort();
    const placeId = `${city.city.key}:test-place:1`;
    return fc
      .tuple(fc.tuple(...keys.map(stateArb)), fc.uniqueArray(fc.stringMatching(/^[a-z0-9]{1,8}$/), { maxLength: options.records === "none" ? 0 : 14, minLength: options.records === "some" ? 1 : 0 }), fc.boolean(), fc.boolean())
      .chain(([generated, ids, withPlace, business]) => {
        let states: DatasetState[] = [...generated];
        if (options.records === "some" && !states.some((s) => s.covered)) {
          const first = states[0] as DatasetState;
          states = [{ datasetKey: first.datasetKey, read: "live", covered: true, loadedAt: first.loadedAt ?? "2026-11-01T00:00:00.000Z", stale: first.stale, problems: [] }, ...states.slice(1)];
        }
        const coveredKeys = states.filter((s) => s.covered).map((s) => s.datasetKey);
        const recordsArb: fc.Arbitrary<CivicRecord[]> = coveredKeys.length === 0 ? fc.constant([]) : fc.tuple(...ids.map((id) => recordArb(city, placeId, coveredKeys, id)));
        return recordsArb.map((records): ReportCase => {
          const coveredStates = states.filter((s) => s.covered);
          const stale = coveredStates.some((s) => s.stale);
          const complete = states.length > 0 && states.every((s) => s.covered && !s.problems.some((p) => p.code === "address-spelling"));
          const report: PlaceReport = { records, rejects: [], questions: [], datasets: states, stale, complete };
          const loaded = coveredStates.flatMap((s) => (s.loadedAt === undefined ? [] : [s.loadedAt])).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
          if (loaded !== undefined) report.summary = summarise(placeId, records, { dataLoadedAt: loaded, stale });
          if (withPlace && coveredStates.length > 0) {
            const place: Place = { placeId, city: city.city.key, kind: business ? "business" : "building", address: "100 Test Street", normalisedAddress: "100 TEST ST", locality: "Testville" };
            if (business) place.tradeName = "Test Kitchen";
            report.place = place;
          }
          return { city, report };
        });
      });
  });
}
