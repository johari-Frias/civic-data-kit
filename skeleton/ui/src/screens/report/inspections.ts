/**
 * Inspections (inspection-finder design.md "Inspections"): a business's records grouped by date, and its serious
 * violations. An inspection is the records of one business with the same `eventDate`. Results and grades are kept
 * exactly as the city published them: nothing is dropped, nothing is picked, nothing is turned into a score (C47,
 * requirement 7). Properties IF1 to IF3 check these functions.
 */
import type { CivicRecord } from "@civic-data-kit/core";
import { newestFirst } from "../logic/report-view";

export interface Inspection {
  /** The inspection date, YYYY-MM-DD. */
  eventDate: string;
  /** The distinct `result` values of `records`, in their order, unchanged. */
  results: string[];
  /** The distinct `grade` values of `records`, in their order, unchanged. */
  grades: string[];
  /** The business's records with this date, ordered by id. */
  records: CivicRecord[];
  /** The `sourceUrl` of the first of `records`. */
  sourceUrl: string;
}

/** Code-unit order of ids, so the server and the browser agree. */
function byId(a: CivicRecord, b: CivicRecord): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** The distinct values, in the order they first appear. A record without the value adds nothing. */
function distinct(values: ReadonlyArray<string | undefined>): string[] {
  return [...new Set(values.filter((v): v is string => v !== undefined))];
}

/** The records grouped into inspections, one per distinct `eventDate`, newest first. */
export function inspectionsOf(records: readonly CivicRecord[]): Inspection[] {
  const byDate = new Map<string, CivicRecord[]>();
  for (const record of records) {
    const group = byDate.get(record.eventDate);
    if (group === undefined) byDate.set(record.eventDate, [record]);
    else group.push(record);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a > b ? -1 : a < b ? 1 : 0))
    .map(([eventDate, group]) => {
      const ordered = [...group].sort(byId);
      const first = ordered[0] as CivicRecord;
      return {
        eventDate,
        results: distinct(ordered.map((r) => r.result)),
        grades: distinct(ordered.map((r) => r.grade)),
        records: ordered,
        sourceUrl: first.sourceUrl,
      };
    });
}

/** The records whose shared severity is high, newest first, then by id. */
export function seriousOf(records: readonly CivicRecord[]): CivicRecord[] {
  return records.filter((r) => r.severity === "high").sort(newestFirst);
}
