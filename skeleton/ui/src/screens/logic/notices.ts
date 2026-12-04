/**
 * The notices of a report (kit-ui design.md "The report view", property KU6), derived from its dataset states only:
 * - snapshot, when any dataset was read from a snapshot, with the earliest snapshot date (requirements 17.1, 17.2);
 * - stale, when a dataset that covers the place is stale, with the oldest of them (requirement 16.1);
 * - incomplete, when the report is not complete, holds records and some dataset does not cover the place, naming
 *   each such dataset (requirement 14.3);
 * - address spelling, when a dataset was read by the address spelling of one search hit (requirement 14.4).
 * They appear in that order.
 */
import type { DatasetState, PlaceReport } from "@civic-data-kit/adapters";
import type { NoticeProps } from "../../components/notice";
import { earliestTime } from "./freshness";

export type ReportNotice = Extract<NoticeProps, { kind: "snapshot" | "stale" | "incomplete" | "address-spelling" }>;

/** The time a dataset's age is measured from: the city's last update when known, otherwise the load time (core's `datasetAgeDays`). */
function ageReference(state: DatasetState): string | undefined {
  return state.sourceUpdatedAt ?? state.loadedAt;
}

export function reportNotices(report: Pick<PlaceReport, "datasets" | "complete" | "records">, nameOf: (datasetKey: string) => string): ReportNotice[] {
  const notices: ReportNotice[] = [];
  const snapshotAt = earliestTime(report.datasets.flatMap((d) => (d.read === "snapshot" && d.snapshotTakenAt !== undefined ? [d.snapshotTakenAt] : [])));
  if (snapshotAt !== undefined) notices.push({ kind: "snapshot", snapshotTakenAt: snapshotAt });

  const stale = report.datasets.filter((d) => d.covered && d.stale && d.loadedAt !== undefined);
  const oldestAt = earliestTime(stale.flatMap((d) => ageReference(d) ?? []));
  const oldest = stale.find((d) => ageReference(d) === oldestAt);
  if (oldest?.loadedAt !== undefined) notices.push({ kind: "stale", sourceUpdatedAt: oldest.sourceUpdatedAt, loadedAt: oldest.loadedAt });

  const uncovered = report.datasets.filter((d) => !d.covered);
  if (!report.complete && report.records.length > 0 && uncovered.length > 0) notices.push({ kind: "incomplete", datasets: uncovered.map((d) => nameOf(d.datasetKey)) });

  if (report.datasets.some((d) => d.problems.some((p) => p.code === "address-spelling"))) notices.push({ kind: "address-spelling" });
  return notices;
}
