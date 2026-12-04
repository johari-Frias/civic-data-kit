import { RECORD_KINDS, SEVERITIES, STATUSES, type CivicRecord, type RecordKind, type Severity, type Status } from "@civic-data-kit/core";

/** The chosen value of each record filter. "all" leaves that field unfiltered. */
export interface FilterValue {
  status: "all" | Status;
  kind: "all" | RecordKind;
  severity: "all" | Severity;
}

export const NO_FILTERS: FilterValue = { status: "all", kind: "all", severity: "all" };

/** The values present in the records, for each filter, in the model's order (requirement 14.5). */
export function filterOptions(records: readonly CivicRecord[]): { status: Status[]; kind: RecordKind[]; severity: Severity[] } {
  const status = new Set<Status>();
  const kind = new Set<RecordKind>();
  const severity = new Set<Severity>();
  for (const r of records) {
    status.add(r.status);
    kind.add(r.kind);
    severity.add(r.severity);
  }
  return {
    status: STATUSES.filter((s) => status.has(s)),
    kind: RECORD_KINDS.filter((k) => kind.has(k)),
    severity: SEVERITIES.filter((s) => severity.has(s)),
  };
}

function matches(r: CivicRecord, value: FilterValue): boolean {
  return (
    (value.status === "all" || r.status === value.status) &&
    (value.kind === "all" || r.kind === value.kind) &&
    (value.severity === "all" || r.severity === value.severity)
  );
}

/** The records that match every chosen value, in input order (property DS9). */
export function filterRecords(records: readonly CivicRecord[], value: FilterValue): CivicRecord[] {
  return records.filter((r) => matches(r, value));
}

/** How many records a choice would leave: the length of `filterRecords` with that change applied. */
export function optionCount(records: readonly CivicRecord[], value: FilterValue, change: Partial<FilterValue>): number {
  const next = { ...value, ...change };
  let n = 0;
  for (const r of records) if (matches(r, next)) n += 1;
  return n;
}
