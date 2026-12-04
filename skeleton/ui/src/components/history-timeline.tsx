"use client";
import { useId, type ReactNode } from "react";
import { useUi } from "../provider";
import { Card } from "./card";
import { TextLink } from "./text-link";

/** One dated event of a history, such as one inspection. */
export interface HistoryItem {
  /** A stable key, unique in the list. */
  id: string;
  /** YYYY-MM-DD. */
  eventDate: string;
  /** What the event says, shown unchanged: the results as the city published them, or the record's reviewed title. */
  texts: readonly string[];
  /** The grades as the city published them, when there are any. */
  grades?: readonly string[];
  /** When the event groups several records: shown as "{count} records". */
  recordCount?: number;
  /** The official record. */
  sourceUrl: string;
}

export interface HistoryTimelineProps {
  /** The app's heading, for example "Inspection history". */
  title: string;
  items: readonly HistoryItem[];
}

/** The items newest first by `eventDate`; items on the same date keep their order. */
export function historyOrder(items: readonly HistoryItem[]): HistoryItem[] {
  return [...items].sort((a, b) => (a.eventDate < b.eventDate ? 1 : a.eventDate > b.eventDate ? -1 : 0));
}

/**
 * The history timeline (requirement 13.4, N6): a card with the app's heading, then an ordered list, newest first, on
 * a 2 px `line` rail. Each item has a 12 px circle on the rail, the date in monospace, its texts at `--text-body`, each
 * grade as a small `inset` pill, and "See the official record".
 */
export function HistoryTimeline({ title, items }: HistoryTimelineProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  return (
    <Card padding={18} as="section" aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="font-heading text-card-lg">
        {title}
      </h2>
      <ol className="ml-1.5 flex flex-col gap-4 border-l-2 border-line pl-5">
        {historyOrder(items).map((item) => (
          <li key={item.id} className="relative flex flex-col gap-1" data-history-item={item.eventDate}>
            <span aria-hidden="true" className="absolute -left-[27px] top-0.5 size-3 rounded-full border-2 border-outline bg-card" />
            <time dateTime={item.eventDate} className="font-mono text-mono text-text-muted">
              {ui.date(item.eventDate)}
            </time>
            {item.texts.map((text, i) => (
              <p key={`${i}-${text}`} className="text-body [overflow-wrap:anywhere]">
                {text}
              </p>
            ))}
            {((item.grades !== undefined && item.grades.length > 0) || item.recordCount !== undefined) && (
              <div className="flex flex-wrap items-center gap-2">
                {item.grades?.map((grade, i) => (
                  <span
                    key={`${i}-${grade}`}
                    className="inline-flex shrink-0 items-center whitespace-nowrap rounded-pill bg-inset px-2.5 py-0.75 font-body text-pill-sm text-text"
                  >
                    {ui.t("latest.grade", { grade })}
                  </span>
                ))}
                {item.recordCount !== undefined && (
                  <span className="text-small text-text-muted">{ui.t("history.records", { count: item.recordCount })}</span>
                )}
              </div>
            )}
            <TextLink kind="official" href={item.sourceUrl} />
          </li>
        ))}
      </ol>
    </Card>
  );
}
