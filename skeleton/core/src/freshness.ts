const MS_PER_DAY = 86_400_000;

export interface AgeInput {
  /** When the source last updated the dataset, if known. ISO date-time. */
  sourceUpdatedAt?: string | undefined;
  /** When the kit loaded the data. ISO date-time. */
  loadedAt: string;
  now: Date;
}

/** Age in days, measured from the source's last update when known, and from the load time otherwise. */
export function datasetAgeDays({ sourceUpdatedAt, loadedAt, now }: AgeInput): number {
  const reference = Date.parse(sourceUpdatedAt ?? loadedAt);
  if (Number.isNaN(reference)) throw new Error(`datasetAgeDays: "${sourceUpdatedAt ?? loadedAt}" is not a date-time.`);
  return (now.getTime() - reference) / MS_PER_DAY;
}

/** Stale when the age is greater than the threshold. An age equal to the threshold is not stale. */
export function isStale(input: AgeInput & { staleAfterDays: number }): boolean {
  return datasetAgeDays(input) > input.staleAfterDays;
}

/** A report is stale if any dataset that feeds it is stale. */
export function anyStale(flags: readonly boolean[]): boolean {
  return flags.some((f) => f);
}
