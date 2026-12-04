/**
 * The print view of a report (kit-ui design.md "Print", requirement 27, property KU11): every record of the report
 * once, newest first, whatever the filters or the focused records on screen; the sources with their addresses; the
 * city's disclaimer and terms; and what the printed header needs (the app, the place, when the data was loaded).
 */
import type { Place } from "@civic-data-kit/core";
import type { Freshness, RecordView } from "../../types";
import type { ReportView } from "./report-view";

export interface PrintSource {
  name: string;
  /** The city's page for the dataset, written out in print. */
  url: string;
}

export interface PrintView {
  appName: string;
  place?: Place;
  freshness?: Freshness;
  /** Every record of the report, once, newest first. */
  records: RecordView[];
  sources: PrintSource[];
  /** The city's own disclaimer, unchanged, and its terms of use. */
  cityTerms?: { city: string; disclaimer: string; url: string };
}

export interface PrintContext {
  appName: string;
  city?: { name: string; terms: { url: string; disclaimer: string } };
}

export function printView(view: ReportView, ctx: PrintContext): PrintView {
  const out: PrintView = {
    appName: ctx.appName,
    // `rows` holds every record of the report once, newest first; the filters and the focus only narrow what the
    // screen's lists show (property KU4), so the print view never depends on them.
    records: [...view.rows],
    sources: view.sources.map((s) => ({ name: s.name, url: s.landingUrl })),
  };
  if (view.place !== undefined) out.place = view.place;
  if (view.freshness !== undefined) out.freshness = view.freshness;
  if (ctx.city !== undefined) out.cityTerms = { city: ctx.city.name, disclaimer: ctx.city.terms.disclaimer, url: ctx.city.terms.url };
  return out;
}
