/** The tallest bar of the "Reports by year" chart, in CSS pixels (design.md 6.8 and the reference HTML). */
export const BAR_MAX_HEIGHT = 60;
/** Below this column width the chart scrolls sideways inside its card (requirement 13.3, N5). */
export const MIN_COLUMN_WIDTH = 28;

export interface YearColumn {
  year: number;
  count: number;
  /** Bar height in CSS pixels: round(60 x count / max), and 0 when every count is 0 (property DS8). */
  height: number;
}

function safeCount(count: number): number {
  return Number.isFinite(count) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(count))) : 0;
}

/**
 * One column per year from the earliest to the latest year given, ascending. A year with no entry counts 0, and two
 * entries for the same year add up. Counts that are not whole numbers of at least 0 are read as their whole part, and
 * anything that is not a finite number as 0, so bad data never throws.
 */
export function yearColumns(byYear: ReadonlyArray<{ year: number; count: number }>): YearColumn[] {
  const counts = new Map<number, number>();
  for (const { year, count } of byYear) {
    if (!Number.isInteger(year)) continue;
    counts.set(year, Math.min(Number.MAX_SAFE_INTEGER, (counts.get(year) ?? 0) + safeCount(count)));
  }
  if (counts.size === 0) return [];
  const first = Math.min(...counts.keys());
  const last = Math.max(...counts.keys());
  const max = Math.max(...counts.values());
  const columns: YearColumn[] = [];
  for (let year = first; year <= last; year += 1) {
    const count = counts.get(year) ?? 0;
    columns.push({ year, count, height: max === 0 ? 0 : Math.round((BAR_MAX_HEIGHT * count) / max) });
  }
  return columns;
}
