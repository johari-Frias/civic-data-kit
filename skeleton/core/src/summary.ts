import { yearOf } from "./dates";
import { SEVERITIES, type CivicRecord, type Severity, type Summary } from "./model";

/** Builds the summary of one place from records. Only that place's records are counted. */
export function summarise(
  placeId: string,
  records: readonly CivicRecord[],
  context: { dataLoadedAt: string; stale: boolean },
): Summary {
  const own = records.filter((r) => r.placeId === placeId);
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, { open: 0, closed: 0 }])) as Record<Severity, { open: number; closed: number }>;
  let open = 0;
  let closed = 0;
  let mostRecent: CivicRecord | undefined;
  const years = new Map<number, number>();

  for (const r of own) {
    if (r.status === "open") {
      open += 1;
      bySeverity[r.severity].open += 1;
    } else if (r.status === "closed") {
      closed += 1;
      bySeverity[r.severity].closed += 1;
    }
    if (
      mostRecent === undefined ||
      r.eventDate > mostRecent.eventDate ||
      (r.eventDate === mostRecent.eventDate && r.id > mostRecent.id)
    ) {
      mostRecent = r;
    }
    const year = yearOf(r.eventDate);
    years.set(year, (years.get(year) ?? 0) + 1);
  }

  const byYear: Summary["byYear"] = [];
  if (years.size > 0) {
    const first = Math.min(...years.keys());
    const last = Math.max(...years.keys());
    for (let year = first; year <= last; year += 1) byYear.push({ year, count: years.get(year) ?? 0 });
  }

  const summary: Summary = {
    placeId,
    total: own.length,
    open,
    closed,
    bySeverity,
    byYear,
    dataLoadedAt: context.dataLoadedAt,
    stale: context.stale,
  };
  if (mostRecent !== undefined) summary.mostRecent = { id: mostRecent.id, eventDate: mostRecent.eventDate };
  return summary;
}
