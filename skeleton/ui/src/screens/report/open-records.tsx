"use client";
/**
 * The `open-records` part (kit-ui design.md "Records"): the open records, newest first, under the app's heading, or the
 * app's sentence when none is open, then the row-end link "See all {n} reports" to the full list (requirement 8.1).
 */
import type { ReactNode } from "react";
import { RecordList } from "../../components/record-list";
import { useUi } from "../../provider";
import { fillText, type AppMessages } from "../app-messages";
import type { ReportView } from "../logic/report-view";

export interface OpenRecordsPartProps {
  view: ReportView;
  messages: AppMessages;
  /** The full list's address on this page, when the report has the `records` part. */
  allHref?: string;
}

/** A text `checkAppWording` requires for this part. */
function required<T>(value: T | undefined, key: string): T {
  if (value === undefined) throw new Error(`The app wording lacks report.${key} (for the "open-records" part).`);
  return value;
}

export function OpenRecordsPart({ view, messages, allHref }: OpenRecordsPartProps): ReactNode {
  const ui = useUi();
  const report = messages.report;
  const end =
    allHref === undefined ? undefined : { href: allHref, label: fillText(ui.locale, required(report.seeAll, "seeAll"), { count: view.rows.length }, (value) => ui.number(value)) };
  return (
    <div data-part="open-records">
      <RecordList heading={required(report.openHeading, "openHeading")} rows={view.openRows} emptyText={required(report.noneOpen, "noneOpen")} {...(end === undefined ? {} : { end })} />
    </div>
  );
}
