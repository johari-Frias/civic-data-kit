"use client";
import { useId, useRef, type ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { useUi } from "../provider";
import type { RecordView } from "../types";
import { RecordRow } from "./record-row";
import { TextLink } from "./text-link";

export interface RecordListProps {
  /** The app's section heading, for example "What is still open". */
  heading: string;
  rows: readonly RecordView[];
  /** The app's last row link, for example "See all 12 reports". */
  end?: { href: string; label: string };
  /** The app's sentence when there are no rows and no filter is chosen, for example "Nothing is open here." */
  emptyText?: string;
  /** Given when the filters leave no rows: the card says so and offers to clear them (requirement 14.7, N7). */
  onClearFilters?: () => void;
}

/**
 * The record list (design.md 6.9, requirement 14.1): the section heading, then one card holding the rows divided by
 * `line`, then the optional row-end link. When filters leave no rows, the card says that none of this place's records
 * match and offers "Clear filters", and never uses the empty-state sentence (14.7). Clearing moves focus to the heading,
 * because the button goes away with the message.
 */
export function RecordList({ heading, rows, end, emptyText, onClearFilters }: RecordListProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="pl-1 font-heading text-section">
        {heading}
      </h2>
      <div className="flex flex-col rounded-card bg-card px-4 py-1.5 text-text">
        {rows.length > 0 ? (
          <ul className="flex flex-col">
            {rows.map((view) => (
              <li key={view.record.id} className="border-line not-first:border-t">
                <RecordRow {...view} />
              </li>
            ))}
          </ul>
        ) : onClearFilters !== undefined ? (
          <div className="flex flex-col items-start gap-1 py-3" data-no-match="">
            <p className="text-body">{ui.t("filters.none")}</p>
            <AriaButton
              onPress={() => {
                onClearFilters();
                // the button leaves the page with the message, so focus goes to the list's heading instead of the body
                headingRef.current?.focus();
              }}
              className="inline-flex min-h-chip cursor-pointer items-center type-link text-link data-hovered:text-link-hover data-hovered:underline"
            >
              {ui.t("filters.clear")}
            </AriaButton>
          </div>
        ) : (
          emptyText !== undefined && <p className="py-3 text-body">{emptyText}</p>
        )}
        {end !== undefined && (
          <TextLink kind="row-end" href={end.href}>
            {end.label}
          </TextLink>
        )}
      </div>
    </section>
  );
}
