/**
 * Freshness of a report and of its datasets (kit-ui design.md "The report view", property KU9). The badge shows the
 * earliest load time of the datasets that cover the place, the stale state when the report is stale, and the earliest
 * snapshot date of the covered datasets read from a snapshot (requirements 9.2, 16.2, 17.2).
 */
import type { DatasetState, PlaceReport } from "@civic-data-kit/adapters";
import type { Freshness } from "../../types";

/** The earliest of some ISO date-times, compared as instants. Undefined for none. Equal instants keep the first. */
export function earliestTime(times: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestMs = Number.POSITIVE_INFINITY;
  for (const time of times) {
    const ms = Date.parse(time);
    if (Number.isNaN(ms)) throw new Error(`earliestTime: "${time}" is not a date-time`);
    if (ms < bestMs) {
      best = time;
      bestMs = ms;
    }
  }
  return best;
}

/** One dataset's freshness, or undefined when it was not read. */
export function datasetFreshness(state: DatasetState): Freshness | undefined {
  if (state.loadedAt === undefined) return undefined;
  const freshness: Freshness = { loadedAt: state.loadedAt, stale: state.stale };
  if (state.read === "snapshot" && state.snapshotTakenAt !== undefined) freshness.snapshotTakenAt = state.snapshotTakenAt;
  return freshness;
}

/**
 * The report's freshness for the badge, or undefined when the report has no summary (no dataset covers the place),
 * because then there is no figure to date.
 */
export function reportFreshness(report: Pick<PlaceReport, "datasets" | "stale" | "summary">): Freshness | undefined {
  if (report.summary === undefined) return undefined;
  const covered = report.datasets.filter((d) => d.covered);
  const loadedAt = earliestTime(covered.flatMap((d) => (d.loadedAt === undefined ? [] : [d.loadedAt])));
  if (loadedAt === undefined) return undefined;
  const freshness: Freshness = { loadedAt, stale: report.stale };
  const snapshot = earliestTime(covered.flatMap((d) => (d.read === "snapshot" && d.snapshotTakenAt !== undefined ? [d.snapshotTakenAt] : [])));
  if (snapshot !== undefined) freshness.snapshotTakenAt = snapshot;
  return freshness;
}
