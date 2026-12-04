"use client";
/**
 * The `latest-inspection` part (inspection-finder design.md "The report parts", requirement 7): the first inspection
 * of `inspectionsOf`, shown with the design-system `LatestInspectionCard` (N4 as changed by C47): its date, every
 * result and every grade the city published on that date's records, unchanged, the freshness line and the official
 * record link. With no records the part draws nothing, and the empty or incomplete state takes its place.
 */
import type { ReactNode } from "react";
import { LatestInspectionCard } from "../../components/latest-inspection-card";
import type { ReportView } from "../logic/report-view";
import { inspectionsOf } from "./inspections";

export function LatestInspectionPart({ view }: { view: ReportView }): ReactNode {
  if (view.freshness === undefined) return null;
  const latest = inspectionsOf(view.rows.map((row) => row.record))[0];
  if (latest === undefined) return null;
  const { eventDate, results, grades, sourceUrl } = latest;
  return (
    <div data-part="latest-inspection">
      <LatestInspectionCard inspection={{ eventDate, results, grades, sourceUrl }} freshness={view.freshness} />
    </div>
  );
}
