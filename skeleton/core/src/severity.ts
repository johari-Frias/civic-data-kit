import type { Severity } from "./model";
import { fold } from "./status";
import { cell, type RawRow } from "./values";

export type SeverityRule =
  | { rule: "none"; labelField?: string | undefined }
  | { rule: "map"; field: string; map: Record<string, Severity>; default?: Severity | undefined };

export interface SeverityResult {
  severity: Severity;
  sourceSeverityLabel?: string;
}

/** Severity comes only from the mapping rule. Description text is never read. */
export function mapSeverity(row: RawRow, rule: SeverityRule): SeverityResult {
  if (rule.rule === "none") {
    const label = rule.labelField === undefined ? undefined : cell(row, rule.labelField);
    return label === undefined ? { severity: "unknown" } : { severity: "unknown", sourceSeverityLabel: label };
  }
  const label = cell(row, rule.field);
  const fallback: Severity = rule.default ?? "unknown";
  if (label === undefined) return { severity: fallback };
  const folded = fold(label);
  const match = Object.entries(rule.map).find(([key]) => fold(key) === folded);
  return { severity: match === undefined ? fallback : match[1], sourceSeverityLabel: label };
}
