"use client";
import type { Place } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import { useUi } from "../provider";
import type { Freshness, RecordView } from "../types";
import { RecordRow } from "./record-row";

export interface PrintLayoutProps {
  /** The app's name, from its catalogue. */
  appName: string;
  place?: Place;
  /** When the report's data was loaded, for "Data loaded {time}". */
  freshness?: Freshness;
  /** The city's own disclaimer, printed unchanged, and its terms of use. */
  cityTerms?: { city: string; disclaimer: string; url: string };
  /** Every record of the report, printed in full whatever the screen's filters show. */
  records: readonly RecordView[];
  /** The app's heading for the full list ("Every record"). */
  recordsHeading: string;
  /** Each source of the report and the address of its page. */
  sources: ReadonlyArray<{ name: string; url: string }>;
  /**
   * True while the page is printed (the browser's `beforeprint`, or print media). The printed parts exist only then,
   * so the screen never holds a second, hidden copy of the records.
   */
  printing: boolean;
  /** The report as shown on screen. Its controls carry `print:hidden`. */
  children: ReactNode;
}

const PRINT_TEXT = "font-body text-body text-text";
const PRINT_SMALL = "font-body text-small text-text-muted";
/** An address written out after its link in print, at 12 px (N19). */
const PRINT_URL = "print-url font-mono text-text-muted [overflow-wrap:anywhere]";

/**
 * The print layout (design-system design.md "Print layout", N19). On screen it shows only `children`. In print media
 * it adds a header with the app's name, the place, "Printed {date}" and "Data loaded {time}"; after the report, every
 * record in full with the address of its official record written out; and a footer with the disclaimer, the city's
 * disclaimer and terms, and the sources with their addresses. `print.css` removes the dot grid, writes out the
 * address of every other link, keeps each record on one page where it fits, and the print block of `tokens.css` gives
 * the light theme. The printed parts are drawn only while `printing`, so the printed date is the time of printing.
 */
export function PrintLayout({ appName, place, freshness, cityTerms, records, recordsHeading, sources, printing, children }: PrintLayoutProps): ReactNode {
  const ui = useUi();
  if (!printing) return <>{children}</>;
  const business = place?.kind === "business" && place.tradeName !== undefined;
  return (
    <>
      <div className="hidden flex-col gap-1 print:flex" data-print="header">
        <p className="font-heading text-card-lg text-text">{appName}</p>
        {place !== undefined && <p className="font-heading text-address text-text">{business ? place.tradeName : place.address}</p>}
        {place !== undefined && (business || place.locality !== undefined) && (
          <p className={PRINT_SMALL}>{[business ? place.address : undefined, place.locality].filter((part) => part !== undefined).join(", ")}</p>
        )}
        <p className={PRINT_SMALL}>{ui.t("print.printed", { date: ui.dateTime(ui.now().toISOString()) })}</p>
        {freshness !== undefined && <p className={PRINT_SMALL}>{ui.t("print.loaded", { time: ui.dateTime(freshness.loadedAt) })}</p>}
      </div>
      {children}
      <section className="hidden flex-col gap-2 print:flex" data-print="records" data-urls-written="">
        <h2 className="font-heading text-section text-text">{recordsHeading}</h2>
        <ul className="flex flex-col">
          {records.map((row) => (
            <li key={row.record.id} className="border-line not-first:border-t" data-print-record={row.record.id}>
              <RecordRow {...row} />
              <p className={PRINT_URL}>{row.record.sourceUrl}</p>
            </li>
          ))}
        </ul>
      </section>
      <div className="hidden flex-col gap-2 print:flex" data-print="footer" data-urls-written="">
        <p className={PRINT_SMALL}>{ui.t("footer.disclaimer")}</p>
        {cityTerms !== undefined && (
          <>
            {cityTerms.disclaimer !== "" && <p className={PRINT_SMALL}>{ui.t("footer.cityDisclaimer", { disclaimer: cityTerms.disclaimer })}</p>}
            <p className={PRINT_SMALL}>{ui.t("footer.cityTerms", { city: cityTerms.city })}</p>
            <p className={PRINT_URL}>{cityTerms.url}</p>
          </>
        )}
        <h2 className="font-heading text-card text-text">{ui.t("print.sources")}</h2>
        <ul className="flex flex-col gap-1">
          {sources.map((source) => (
            <li key={source.url} className="flex flex-col" data-print-source="">
              <span className={PRINT_TEXT}>{source.name}</span>
              <span className={PRINT_URL}>{source.url}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
