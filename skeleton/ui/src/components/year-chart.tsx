"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MIN_COLUMN_WIDTH, yearColumns } from "../logic/year-chart";
import { useUi } from "../provider";
import { Card } from "./card";

export interface YearChartProps {
  /** The app's title, for example "Reports by year". It is also the caption of the screen-reader table. */
  title: string;
  /** Counts by year, as in `Summary.byYear`. Missing years between the first and the last count 0. */
  byYear: ReadonlyArray<{ year: number; count: number }>;
}

/** The gap between columns, in CSS pixels (the reference HTML). */
const GAP = 10;

/**
 * The "Reports by year" chart (design.md 6.8, requirements 13.1 to 13.3, N5): one column per year, the count in
 * monospace above a rounded `chart-bar` bar up to 60 px high, the year below in `text-muted`. A year with no records
 * shows "0" over a 2 px `line` baseline. The bars and labels are hidden from screen readers, and a visually hidden
 * table lists the same years and counts (property DS8). When the columns would be narrower than 28 px, the chart
 * scrolls sideways inside the card, in a labelled scroll area that the keyboard can reach.
 */
export function YearChart({ title, byYear }: YearChartProps): ReactNode {
  const ui = useUi();
  const headingId = useId();
  const columns = yearColumns(byYear);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (el === null) return;
    const measure = (): void => setScrolls(el.scrollWidth > el.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [columns.length]);
  if (columns.length === 0) return null;
  const n = columns.length;
  const grid = { gridTemplateColumns: `repeat(${n}, minmax(${MIN_COLUMN_WIDTH}px, 1fr))` };
  return (
    <Card padding={16} as="section" aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="font-heading type-card">
        {title}
      </h2>
      <div
        ref={scrollRef}
        className="overflow-x-auto rounded-input"
        data-chart-scroll=""
        {...(scrolls ? { tabIndex: 0, role: "region", "aria-label": ui.t("chart.scroll") } : {})}
      >
        <div aria-hidden="true" className="flex flex-col" style={{ minWidth: `${n * MIN_COLUMN_WIDTH + (n - 1) * GAP}px` }}>
          <div className="grid h-[84px] gap-2.5" style={grid}>
            {columns.map((c) => (
              <div key={c.year} className="flex flex-col items-center justify-end gap-1" data-column={c.year}>
                <span className="font-mono text-mono" data-count="">
                  {ui.number(c.count)}
                </span>
                {c.height > 0 ? (
                  <div className="w-full rounded-bar bg-chart-bar" style={{ height: `${c.height}px` }} data-bar={c.height} />
                ) : (
                  <div className="h-0.5 w-full rounded-pill bg-line" data-baseline="" />
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-2.5 text-center font-mono text-mono text-text-muted" style={grid}>
            {columns.map((c) => (
              <span key={c.year} data-year="">
                {String(c.year)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{ui.t("chart.year")}</th>
            <th scope="col">{ui.t("chart.count")}</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((c) => (
            <tr key={c.year}>
              <th scope="row">{String(c.year)}</th>
              <td>{ui.number(c.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
