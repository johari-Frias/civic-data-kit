"use client";
/**
 * The `serious` part (inspection-finder design.md "The report parts", requirement 8, design F4): the records whose
 * shared severity is high (`seriousOf`), newest first, in a `RecordList` under the app's heading. Each row shows its
 * date, the severity tag with the city's own label beside it, the official wording and the link to the official
 * record. Severity is never compared across cities, and a city that publishes no severity has no serious record: the
 * part shows what the city marked, nothing else.
 *
 * With no serious record: in a complete report, the app's sentence that none of these records are marked as serious;
 * in an incomplete report, nothing, so the incomplete notice stands and the report never says there are none (8.3).
 */
import type { ReactNode } from "react";
import { RecordList } from "../../components/record-list";
import type { RecordView } from "../../types";
import { useUi } from "../../provider";
import { fillText, type AppMessages } from "../app-messages";
import type { ReportView } from "../logic/report-view";
import { seriousOf } from "./inspections";

/** The rows of the serious records, in `seriousOf`'s order. */
export function seriousRows(view: ReportView): RecordView[] {
  const byRecord = new Map(view.rows.map((row) => [row.record, row]));
  return seriousOf(view.rows.map((row) => row.record)).flatMap((record) => {
    const row = byRecord.get(record);
    return row === undefined ? [] : [row];
  });
}

/** The app's wording for this part. `checkAppWording` requires it when the app lists the part. */
function wordingOf(messages: AppMessages, key: "heading" | "none"): string {
  const text = messages.parts?.serious?.[key];
  if (typeof text !== "string") throw new Error(`The app wording lacks parts.serious.${key} (for the "serious" part).`);
  return text;
}

export function SeriousPart({ view, messages }: { view: ReportView; messages: AppMessages }): ReactNode {
  const ui = useUi();
  const rows = seriousRows(view);
  if (rows.length === 0 && !view.complete) return null;
  const heading = fillText(ui.locale, wordingOf(messages, "heading"));
  const none = fillText(ui.locale, wordingOf(messages, "none"));
  return (
    <div data-part="serious">
      <RecordList heading={heading} rows={rows} {...(view.complete ? { emptyText: none } : {})} />
    </div>
  );
}
