"use client";
import type { Summary } from "@civic-data-kit/core";
import { useId, type ReactNode } from "react";
import { showsBreakdown, type SeverityRow } from "../logic/severity-rows";
import { useUi } from "../provider";
import { Card } from "./card";
import { SEVERITY_WORD } from "./severity-tag";
import { StatusPill } from "./status-pill";

export interface PlainSentenceCardProps {
  /** The app's plain sentence, written from the summary ("3 things are still open here."). */
  sentence: string;
  /** The app's supporting sentence, in `text-muted`. */
  supporting: string;
  summary: Summary;
  /** The breakdown of `severityRows(records)` for the same records (N3). Left out, or only "not rated": no breakdown. */
  severityRows?: readonly SeverityRow[];
}

/**
 * The plain-sentence card (design.md 6.6, requirements 12.2 and 12.3): the app's sentence as the heading, its
 * supporting sentence, then the counts as large pills: open and closed always, and "other status" when the summary
 * has records with another status. Then the most recent record date, and the severity breakdown of N3 when given.
 * Every count comes from the summary or the rows it is given (property DS17).
 */
export function PlainSentenceCard({ sentence, supporting, summary, severityRows }: PlainSentenceCardProps): ReactNode {
  const ui = useUi();
  const breakdownId = useId();
  const other = Math.max(0, summary.total - summary.open - summary.closed);
  const rows = severityRows !== undefined && showsBreakdown(severityRows) ? severityRows : undefined;
  return (
    <Card padding={20} as="section" className="flex flex-col gap-2.5">
      <h2 className="font-heading text-sentence">{sentence}</h2>
      <p className="text-body text-text-muted">{supporting}</p>
      <div className="flex flex-wrap gap-2" data-summary-pills="">
        <StatusPill status="open" count={summary.open} size="large" />
        <StatusPill status="closed" count={summary.closed} size="large" />
        {other > 0 && <StatusPill status="other" count={other} size="large" />}
      </div>
      {summary.mostRecent !== undefined && (
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-small text-text-muted">
          <span>{ui.t("summary.mostRecent")}</span>
          <time dateTime={summary.mostRecent.eventDate} className="font-mono text-mono text-text">
            {ui.date(summary.mostRecent.eventDate)}
          </time>
        </p>
      )}
      {rows !== undefined && (
        <div className="mt-1 flex flex-col gap-2 border-t border-line pt-3" data-breakdown="">
          <h3 id={breakdownId} className="text-small font-bold text-text-muted">
            {ui.t("breakdown.heading")}
          </h3>
          <ul aria-labelledby={breakdownId} className="flex flex-col gap-2.5">
            {rows.map((row) => (
              <li key={row.severity} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1" data-severity-row={row.severity}>
                <div className="flex min-w-0 flex-col">
                  <span className="text-body">{ui.t(SEVERITY_WORD[row.severity])}</span>
                  {row.cityLabels.length > 0 && (
                    <span className="text-small text-text-muted">
                      {row.cityLabels.length === 1
                        ? ui.t("severity.cityLabel", { label: row.cityLabels[0] as string })
                        : ui.t("severity.cityLabels", { labels: row.cityLabels.join(", ") })}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <StatusPill status="open" count={row.open} size="small" />
                  <StatusPill status="closed" count={row.closed} size="small" />
                  {row.other > 0 && <StatusPill status="other" count={row.other} size="small" />}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
