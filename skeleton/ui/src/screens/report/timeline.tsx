"use client";
/**
 * The timeline parts (kit-ui design.md "Parts", requirements 7.8 and 23.5), in the two forms an app chooses from:
 * - `timeline-years`: the "Reports by year" chart from `summary.byYear` (design-system `YearChart`, design.md 6.8),
 *   with its screen-reader table.
 * - `timeline-history`: the dated events of the place, newest first (design-system `HistoryTimeline`, N6), as an
 *   ordered list of dated items. A dated event is the place's records of one date (`inspectionsOf`): its texts are the
 *   results as the city published them, or, when the city published none that day, the reviewed plain titles of its
 *   records; its grades as published; the number of records; and the official record of the first of them.
 * With no records, the empty or incomplete state takes the place of both parts.
 */
import type { ReactNode } from "react";
import { HistoryTimeline, type HistoryItem } from "../../components/history-timeline";
import { YearChart } from "../../components/year-chart";
import { recordTitle } from "../../logic/official-wording";
import type { Locale } from "../../messages/keys";
import { useUi } from "../../provider";
import type { RecordView } from "../../types";
import { fillText, type AppMessages } from "../app-messages";
import type { ReportView } from "../logic/report-view";
import { inspectionsOf } from "./inspections";

/** The dated events of the rows, newest first: one per distinct `eventDate`, holding every record of that date. */
export function historyItems(rows: readonly RecordView[], locale: Locale): HistoryItem[] {
  const byRecord = new Map(rows.map((row) => [row.record, row]));
  return inspectionsOf(rows.map((row) => row.record)).map((inspection) => {
    const titles = inspection.records.flatMap((record) => {
      const row = byRecord.get(record);
      if (row === undefined) return [];
      const title = recordTitle(row, locale);
      return title.reviewed ? [title.text] : [];
    });
    const item: HistoryItem = {
      id: inspection.eventDate,
      eventDate: inspection.eventDate,
      texts: inspection.results.length > 0 ? inspection.results : [...new Set(titles)],
      recordCount: inspection.records.length,
      sourceUrl: inspection.sourceUrl,
    };
    if (inspection.grades.length > 0) item.grades = inspection.grades;
    return item;
  });
}

export function TimelineYearsPart({ view }: { view: ReportView }): ReactNode {
  const ui = useUi();
  const byYear = view.summary?.byYear ?? [];
  if (byYear.length === 0) return null;
  return (
    <div data-part="timeline-years">
      <YearChart title={ui.t("screen.report.byYear")} byYear={byYear} />
    </div>
  );
}

/** The app's heading for the history. `checkAppWording` requires it when the app lists the part. */
function headingOf(messages: AppMessages): string {
  const text = messages.parts?.history?.heading;
  if (typeof text !== "string") throw new Error('The app wording lacks parts.history.heading (for the "timeline-history" part).');
  return text;
}

export function TimelineHistoryPart({ view, messages }: { view: ReportView; messages: AppMessages }): ReactNode {
  const ui = useUi();
  const items = historyItems(view.rows, ui.locale);
  if (items.length === 0) return null;
  return (
    <div data-part="timeline-history">
      <HistoryTimeline title={fillText(ui.locale, headingOf(messages))} items={items} />
    </div>
  );
}
