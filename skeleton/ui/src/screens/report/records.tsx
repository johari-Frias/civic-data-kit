"use client";
/**
 * The `records` part (kit-ui design.md "Records"): every record of the report, newest first, with the filters for
 * status, record kind and shared severity (requirements 8.2 and 8.3). Each row shows the official wording by the rule
 * of build-spec 12.6 and links to its official record (design-system `RecordRow`, requirements 8.4 and 8.5). When the
 * address asks for the records behind a question or an AI sentence, only those are shown, with a way back to all of
 * them (S11, requirement 8.7).
 */
import type { ReactNode } from "react";
import { useState } from "react";
import { RecordFilters } from "../../components/record-filters";
import { RecordList } from "../../components/record-list";
import { TextLink } from "../../components/text-link";
import { filterRecords, NO_FILTERS, type FilterValue } from "../../logic/filters";
import { useUi } from "../../provider";
import type { AppMessages } from "../app-messages";
import { ALL_RECORDS_ID, focusedRows, type ReportView } from "../logic/report-view";

export interface RecordsPartProps {
  view: ReportView;
  messages: AppMessages;
  /** The record IDs the address focuses on (`#records=…`). IDs not in the report are ignored. */
  focusIds?: readonly string[];
}

function isFiltered(value: FilterValue): boolean {
  return value.status !== "all" || value.kind !== "all" || value.severity !== "all";
}

export function RecordsPart({ view, messages, focusIds }: RecordsPartProps): ReactNode {
  const ui = useUi();
  const [filters, setFilters] = useState<FilterValue>(NO_FILTERS);
  const focused = focusedRows(view.rows, focusIds);
  const base = focused ?? view.rows;
  const records = base.map((row) => row.record);
  const shown = new Set(filterRecords(records, filters).map((record) => record.id));
  const rows = base.filter((row) => shown.has(row.record.id));
  return (
    <div id={ALL_RECORDS_ID} className="flex flex-col gap-3.5" data-part="records">
      {focused !== undefined && (
        <div className="flex flex-col items-start gap-1 pl-1" data-focused="">
          <p role="status" className="text-small text-text-muted">{ui.t("screen.focused.showing", { count: focused.length })}</p>
          <TextLink kind="action" href={`#${ALL_RECORDS_ID}`}>
            {ui.t("screen.focused.showAll")}
          </TextLink>
        </div>
      )}
      <RecordFilters records={records} value={filters} onChange={setFilters} />
      <RecordList heading={messages.report.allHeading} rows={rows} {...(isFiltered(filters) ? { onClearFilters: () => setFilters(NO_FILTERS) } : {})} />
    </div>
  );
}
