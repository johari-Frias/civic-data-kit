"use client";
import type { ReactNode } from "react";
import { officialWording, recordTitle } from "../logic/official-wording";
import { useUi } from "../provider";
import type { RecordView } from "../types";
import { SeverityTag } from "./severity-tag";
import { StatusPill } from "./status-pill";
import { TextLink } from "./text-link";

export type RecordRowProps = RecordView;

/**
 * One record (design.md 6.9, requirements 14.1 to 14.4 and 14.8). Line 1: the small status pill, the date in
 * monospace and the severity tag where requirement 11 shows one. Line 2: the title, from the reviewed glossary entry
 * or the kind's name. Line 3: "The city wrote:" and the description, or "The city's standard wording for this type of
 * record:" and the reviewed entry's source text, both unchanged, or no line (build-spec 12.6, property DS14). Line 4:
 * the link to the official record. An unreviewed glossary entry changes nothing.
 */
export function RecordRow(view: RecordRowProps): ReactNode {
  const ui = useUi();
  const { record } = view;
  const wording = officialWording(view);
  const title = recordTitle(view, ui.locale);
  return (
    <div className="flex flex-col gap-1 pt-3 pb-1" data-record={record.id}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusPill status={record.status} size="small" />
        <time dateTime={record.eventDate} className="font-mono text-mono text-text-muted">
          {ui.date(record.eventDate)}
        </time>
        <SeverityTag severity={record.severity} cityLabel={record.sourceSeverityLabel} />
      </div>
      <p className="font-heading text-record [overflow-wrap:anywhere]" data-title="">
        {title.text}
      </p>
      {wording.kind !== "none" && (
        <p className="text-official text-text-muted [overflow-wrap:anywhere]" data-wording={wording.kind}>
          {ui.t(wording.kind === "description" ? "record.cityWrote" : "record.standardWording")}{" "}
          <span data-official="">{wording.text}</span>
        </p>
      )}
      <TextLink kind="official" href={record.sourceUrl} />
    </div>
  );
}
