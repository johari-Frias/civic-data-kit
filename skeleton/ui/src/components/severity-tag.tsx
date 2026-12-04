"use client";
import type { Severity } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";

export interface SeverityTagProps {
  /** The record's shared severity. */
  severity: Severity;
  /** This record's own label from its city, shown unchanged. Never another record's or another city's. */
  cityLabel?: string;
}

export const SEVERITY_WORD: Record<Severity, MessageKey> = {
  high: "severity.high",
  medium: "severity.medium",
  low: "severity.low",
  info: "severity.info",
  unknown: "severity.unknown",
};

/** True when a tag is shown: every level except `unknown` without a city label (requirement 11.4). */
export function hasSeverityTag(severity: Severity, cityLabel: string | undefined): boolean {
  return severity !== "unknown" || (cityLabel !== undefined && cityLabel !== "");
}

/**
 * The severity tag (N1): a 24 px pill with no fill, a 1.5 px `text-muted` border and `text-muted` text, the same for
 * every level, so no level is told apart by colour (requirement 11.1). The city's own label follows on the same line,
 * unchanged, at 12 px in `text-muted` (11.2). With `unknown`, only the city's label is shown, and with no label nothing
 * is (N1, 11.4). It shows one record's severity and compares nothing (11.3).
 */
export function SeverityTag({ severity, cityLabel }: SeverityTagProps): ReactNode {
  const ui = useUi();
  const label = cityLabel !== undefined && cityLabel !== "" ? cityLabel : undefined;
  if (!hasSeverityTag(severity, label)) return null;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1" data-severity-tag="">
      {severity !== "unknown" && (
        <span className="inline-flex min-h-6 shrink-0 items-center whitespace-nowrap rounded-pill border-[1.5px] border-text-muted px-2.5 text-pill-sm text-text-muted">
          <span className="sr-only">{ui.t("severity.hidden")} </span>
          {ui.t(SEVERITY_WORD[severity])}
        </span>
      )}
      {label !== undefined && (
        <span className="min-w-0 text-pill-sm font-normal text-text-muted">{ui.t("severity.cityLabel", { label })}</span>
      )}
    </span>
  );
}
