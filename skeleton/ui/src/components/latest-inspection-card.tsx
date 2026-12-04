"use client";
import { useId, type ReactNode } from "react";
import { useUi } from "../provider";
import type { Freshness } from "../types";
import { FreshnessLine } from "./address-card";
import { Card } from "./card";
import { TextLink } from "./text-link";

/** A business's latest inspection (inspection-finder change C47). */
export interface LatestInspection {
  /** The inspection date, YYYY-MM-DD. */
  eventDate: string;
  /** The distinct results the city published for that date, in the order of the records, unchanged. */
  results: readonly string[];
  /** The distinct grades the city published for that date, in the order of the records, unchanged. */
  grades: readonly string[];
  /** The official record of the inspection. */
  sourceUrl: string;
}

export interface LatestInspectionCardProps {
  inspection: LatestInspection;
  freshness: Freshness;
}

/**
 * The latest inspection card (N4, requirement 12.4 as changed by C47): "Latest inspection", the date, "Result as the
 * city published it:" with every result at `--text-section`, every grade in a large pill on `inset`, the freshness
 * line and the official record link. Results and grades are shown exactly as the city published them; the card never
 * picks one of several.
 */
export function LatestInspectionCard({ inspection, freshness }: LatestInspectionCardProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  const results = inspection.results.filter((r) => r !== "");
  const grades = inspection.grades.filter((g) => g !== "");
  return (
    <Card padding={20} as="section" aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h2 id={headingId} className="text-small font-bold text-text-muted">
        {ui.t("latest.heading")}
      </h2>
      <time dateTime={inspection.eventDate} className="font-mono text-mono text-text">
        {ui.date(inspection.eventDate)}
      </time>
      {results.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-small text-text-muted">{ui.t("latest.resultLabel")}</p>
          {results.map((result, i) => (
            <p key={`${i}-${result}`} className="font-heading text-section [overflow-wrap:anywhere]" data-result="">
              {result}
            </p>
          ))}
        </div>
      )}
      {grades.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {grades.map((grade, i) => (
            <span
              key={`${i}-${grade}`}
              className="inline-flex h-pill-lg shrink-0 items-center whitespace-nowrap rounded-pill bg-inset px-3.5 font-body type-link text-text"
              data-grade=""
            >
              {ui.t("latest.grade", { grade })}
            </span>
          ))}
        </div>
      )}
      <FreshnessLine freshness={freshness} />
      <TextLink kind="official" href={inspection.sourceUrl} />
    </Card>
  );
}
