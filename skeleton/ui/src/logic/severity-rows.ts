import { SEVERITIES, type CivicRecord, type Severity } from "@civic-data-kit/core";

/** One row of the severity breakdown (N3): a shared severity that has records, with its counts and the city's labels. */
export interface SeverityRow {
  severity: Severity;
  open: number;
  closed: number;
  /** Records at this level whose status is neither open nor closed. */
  other: number;
  /** The distinct labels the city gave records at this level, unchanged, sorted. */
  cityLabels: string[];
}

/**
 * The severity breakdown of the records it is given: one row per shared severity that has records, in the order
 * high, medium, low, information, not rated (N3). The open and closed counts add up to `summarise`'s open and closed
 * totals for the same records (property DS17). Pass the records of one place.
 */
export function severityRows(records: readonly CivicRecord[]): SeverityRow[] {
  const rows = new Map<Severity, SeverityRow>();
  const labels = new Map<Severity, Set<string>>();
  for (const r of records) {
    let row = rows.get(r.severity);
    if (row === undefined) {
      row = { severity: r.severity, open: 0, closed: 0, other: 0, cityLabels: [] };
      rows.set(r.severity, row);
      labels.set(r.severity, new Set());
    }
    if (r.status === "open") row.open += 1;
    else if (r.status === "closed") row.closed += 1;
    else row.other += 1;
    if (r.sourceSeverityLabel !== undefined && r.sourceSeverityLabel !== "") labels.get(r.severity)?.add(r.sourceSeverityLabel);
  }
  const out: SeverityRow[] = [];
  for (const severity of SEVERITIES) {
    const row = rows.get(severity);
    if (row === undefined) continue;
    // Code-unit order, so the server and the browser sort the same way in every language.
    row.cityLabels = [...(labels.get(severity) ?? [])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    out.push(row);
  }
  return out;
}

/** True when the breakdown says more than the pills: some row is a rated level (N3, "only unknown": no breakdown). */
export function showsBreakdown(rows: readonly SeverityRow[]): boolean {
  return rows.some((row) => row.severity !== "unknown");
}
