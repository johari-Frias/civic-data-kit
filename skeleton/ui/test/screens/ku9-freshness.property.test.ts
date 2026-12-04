/**
 * Property KU9 (kit-ui task 7.4; requirements 9.2, 16.2, 17.2): for any report, the badge's load time is the earliest
 * `loadedAt` of the covered datasets, it is stale exactly when the report is stale, and its snapshot date is the
 * earliest snapshot date of the covered datasets read from a snapshot. Without a summary there is no badge.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { earliestTime, reportFreshness } from "../../src/screens/logic/freshness";
import { citiesOf, instantArb, reportArb, RUNS } from "./report-arbitraries";

const { cities } = citiesOf("lease-check");

describe("KU9: freshness", () => {
  it("dates the report by its covered datasets", () => {
    fc.assert(
      fc.property(reportArb(cities), ({ report }) => {
        const freshness = reportFreshness(report);
        const covered = report.datasets.filter((d) => d.covered);
        if (report.summary === undefined) {
          expect(freshness).toBeUndefined();
          return;
        }
        expect(freshness).toBeDefined();
        if (freshness === undefined) return;
        expect(Date.parse(freshness.loadedAt)).toBe(Math.min(...covered.map((d) => Date.parse(d.loadedAt as string))));
        expect(freshness.stale).toBe(report.stale);
        const snapshots = covered.filter((d) => d.read === "snapshot").map((d) => Date.parse(d.snapshotTakenAt as string));
        if (snapshots.length === 0) expect(freshness.snapshotTakenAt).toBeUndefined();
        else expect(Date.parse(freshness.snapshotTakenAt as string)).toBe(Math.min(...snapshots));
      }),
      RUNS,
    );
  });

  it("earliestTime picks the earliest instant and keeps the first of equal ones", () => {
    fc.assert(
      fc.property(fc.array(instantArb, { maxLength: 8 }), (times) => {
        const got = earliestTime(times);
        if (times.length === 0) expect(got).toBeUndefined();
        else expect(got).toBe(times.find((t) => Date.parse(t) === Math.min(...times.map(Date.parse))));
      }),
      RUNS,
    );
  });
});
