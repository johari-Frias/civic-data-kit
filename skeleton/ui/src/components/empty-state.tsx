"use client";
import { useId, type ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { useUi } from "../provider";
import type { Coverage } from "../types";
import { BuildingOutline } from "./building-outline";
import { Card } from "./card";
export interface EmptyStateProps {
  /** Which datasets were read for the report. The fixed sentence is shown only when `complete` is true (DS13). */
  coverage: Coverage;
  /** Reads the sources again. When given, the incomplete state offers "Try again". */
  onRetry?: () => void;
}
/**
 * A place with no records (N13, requirement 21.1 and 21.2): a card with padding 20 holding the report outline with no
 * markers at the left, as in the address card.
 * - Complete: the heading is the fixed sentence "No records were found, and this does not prove there are no
 *   problems.", then "We searched these city records:" and one line per dataset with when it was loaded.
 * - Incomplete: it never says that no records were found. It says some records could not be read, that it will not
 *   say there are none until every source is read, names each dataset that was read and each one that was not, and
 *   offers "Try again".
 */
export function EmptyState({ coverage, onRetry }: EmptyStateProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  let heading: string;
  let intro: string | undefined;
  let lines: string[];
  if (coverage.complete) {
    heading = ui.t("empty.none");
    intro = coverage.datasets.length > 0 ? ui.t("empty.searched") : undefined;
    lines = coverage.datasets.map((d) => ui.t("empty.datasetLoaded", { dataset: d.name, time: ui.relative(d.freshness.loadedAt) }));
  } else {
    heading = ui.t("empty.incomplete.title");
    intro = ui.t("empty.incomplete.body");
    lines = coverage.datasets.map((d) => {
      if (!d.covered) return ui.t("empty.datasetFailed", { dataset: d.name });
      if (d.freshness === undefined) return ui.t("empty.datasetReadNoTime", { dataset: d.name });
      return ui.t("empty.datasetRead", { dataset: d.name, time: ui.relative(d.freshness.loadedAt) });
    });
  }
  return (
    <Card as="section" aria-labelledby={headingId} padding={20} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
      <BuildingOutline variant="report" openCount={0} surface="card" />
      <div className="flex min-w-0 flex-col gap-2.5">
        <h2 id={headingId} className="font-heading text-section text-text">
          {heading}
        </h2>
        {intro !== undefined && <p className="font-body text-small text-text-muted">{intro}</p>}
        {lines.length > 0 && (
          <ul className="flex flex-col gap-1 font-body text-small text-text-muted">
            {lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}
        {!coverage.complete && onRetry !== undefined && (
          <AriaButton
            onPress={onRetry}
            className="inline-flex min-h-chip cursor-pointer items-center self-start rounded-pill font-body type-link text-link underline data-hovered:text-link-hover print:hidden"
          >
            {ui.t("empty.retry")}
          </AriaButton>
        )}
      </div>
    </Card>
  );
}
