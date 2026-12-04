/**
 * The report view (kit-ui design.md "The report view"): pure functions that turn a driver's `PlaceReport` into what the
 * report parts show. Counts come from the report's summary (property KU3), every record appears once, newest first
 * (property KU4), and freshness, coverage and notices come from the dataset states (properties KU5, KU6, KU9).
 */
import type { LiveCity, PlaceReport } from "@civic-data-kit/adapters";
import { findEntry, GlossaryEntrySchema, type CivicRecord, type GlossaryEntry, type Mapping, type Place, type Question, type Summary } from "@civic-data-kit/core";
import { formatCalendarDate, formatMonthYear } from "../../format/dates";
import { severityRows, type SeverityRow } from "../../logic/severity-rows";
import type { Locale } from "../../messages/keys";
import type { Coverage, Freshness, RecordView } from "../../types";
import { decodeJson, encodeJson } from "../address";
import { fillText, type AppMessages } from "../app-messages";
import type { ReportPart } from "../config";
import { datasetName } from "./datasets";
import { datasetFreshness, reportFreshness } from "./freshness";
import { reportNotices, type ReportNotice } from "./notices";

/** The id of the full record list, the target of "See all {n} reports". */
export const ALL_RECORDS_ID = "all-records";
/** The id of the sources card, the target of "See the sources". */
export const SOURCES_ID = "sources";

/** One dataset of the app as the sources card lists it (S10, requirements 9.3 and 17.4). */
export interface SourceView {
  datasetKey: string;
  /** The app's name for the dataset, or "{city} {kind} records". */
  name: string;
  /** The city's page for the dataset. */
  landingUrl: string;
  read: "live" | "snapshot" | "none";
  loadedAt?: string;
  snapshotTakenAt?: string;
  stale: boolean;
  /** The city's notice about the dataset, unchanged. */
  notice?: string;
}

export interface ReportCounts {
  total: number;
  open: number;
  closed: number;
  /** Records whose status is neither open nor closed: `total - open - closed`. */
  other: number;
  mostRecent?: { id: string; eventDate: string };
}

export interface ReportView {
  place?: Place;
  summary?: Summary;
  /** The badge's freshness. Absent without a summary. */
  freshness?: Freshness;
  complete: boolean;
  coverage: Coverage;
  notices: ReportNotice[];
  /** Absent without a summary. */
  counts?: ReportCounts;
  severityRows: SeverityRow[];
  /** Every record, newest first, then by id. */
  rows: RecordView[];
  /** The open records, in the same order. */
  openRows: RecordView[];
  /** One per dataset of the app, in the driver's order. */
  sources: SourceView[];
  /** The driver's questions (core `questionsFor`, decision 002), in its order. Empty for a business or no records. */
  questions: Question[];
}

export interface ReportContext {
  city: LiveCity;
  /** The city's glossary entries for the app's datasets. Only reviewed entries are ever used. */
  glossary: readonly GlossaryEntry[];
  messages: AppMessages;
  locale: Locale;
}

/** Newest first by `eventDate`, then by `id` in code-unit order, so the server and the browser agree. */
export function newestFirst(a: CivicRecord, b: CivicRecord): number {
  if (a.eventDate !== b.eventDate) return a.eventDate > b.eventDate ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** A bundle's glossary entries, checked with core's schema. An entry that fails is a build defect and throws. */
export function glossaryOf(entries: readonly unknown[]): GlossaryEntry[] {
  return entries.map((entry, i) => {
    const parsed = GlossaryEntrySchema.safeParse(entry);
    if (!parsed.success) throw new Error(`The glossary entry ${i} of the city bundle is invalid.`);
    return parsed.data;
  });
}

function mappingOf(city: LiveCity, datasetKey: string): Mapping {
  const mapping = city.mappings.find((m) => m.datasetKey === datasetKey);
  if (mapping === undefined) throw new Error(`The report names the dataset "${datasetKey}", which is not a dataset of the city "${city.city.key}".`);
  return mapping;
}

export function reportView(report: PlaceReport, ctx: ReportContext): ReportView {
  const nameOf = (datasetKey: string): string => datasetName(ctx.messages, ctx.city.city, mappingOf(ctx.city, datasetKey), ctx.locale);
  const glossary = { city: ctx.city.city.key, entries: [...ctx.glossary] };
  const rows: RecordView[] = [...report.records].sort(newestFirst).map((record) => {
    const view: RecordView = { record, datasetName: nameOf(record.datasetKey) };
    const entry = record.category === undefined ? undefined : findEntry(glossary, record.datasetKey, record.category);
    if (entry !== undefined) view.glossaryEntry = entry;
    return view;
  });

  const coverage: Coverage = report.complete
    ? { complete: true, datasets: report.datasets.flatMap((d) => {
        const freshness = datasetFreshness(d);
        return freshness === undefined ? [] : [{ name: nameOf(d.datasetKey), freshness }];
      }) }
    : { complete: false, datasets: report.datasets.map((d) => {
        const freshness = datasetFreshness(d);
        return freshness === undefined ? { name: nameOf(d.datasetKey), covered: d.covered } : { name: nameOf(d.datasetKey), covered: d.covered, freshness };
      }) };

  const sources: SourceView[] = report.datasets.map((d) => {
    const mapping = mappingOf(ctx.city, d.datasetKey);
    const source: SourceView = { datasetKey: d.datasetKey, name: nameOf(d.datasetKey), landingUrl: mapping.source.landingUrl, read: d.read, stale: d.stale };
    if (d.loadedAt !== undefined) source.loadedAt = d.loadedAt;
    if (d.snapshotTakenAt !== undefined) source.snapshotTakenAt = d.snapshotTakenAt;
    if (mapping.notice !== undefined) source.notice = mapping.notice;
    return source;
  });

  const view: ReportView = {
    complete: report.complete,
    coverage,
    notices: reportNotices(report, nameOf),
    severityRows: severityRows(report.records),
    rows,
    openRows: rows.filter((r) => r.record.status === "open"),
    sources,
    questions: [...report.questions],
  };
  if (report.place !== undefined) view.place = report.place;
  const summary = report.summary;
  if (summary !== undefined) {
    view.summary = summary;
    const counts: ReportCounts = { total: summary.total, open: summary.open, closed: summary.closed, other: summary.total - summary.open - summary.closed };
    if (summary.mostRecent !== undefined) counts.mostRecent = summary.mostRecent;
    view.counts = counts;
  }
  const freshness = reportFreshness(report);
  if (freshness !== undefined) view.freshness = freshness;
  return view;
}

/**
 * What the plain sentence counts. With the `open-records` part (Lease Check), the sentence counts open records and the
 * supporting sentence closed ones; otherwise (Inspection Finder) the sentence counts every record (kit-ui decision 17,
 * lease-check and inspection-finder "Wording").
 */
export type SentenceMode = "open" | "total";

export function sentenceMode(parts: readonly ReportPart[]): SentenceMode {
  return parts.includes("open-records") ? "open" : "total";
}

export interface PlainSentences {
  sentence: string;
  supporting: string;
  /** The number the sentence states: the open count, or the total. */
  count: number;
}

/**
 * The plain sentence and its supporting sentence from the app's wording and the summary (requirement 7.7). The wording
 * may use `{count}`, `{month}` (month and year of the most recent record) and `{date}` (its day). Undefined when the
 * summary has no records.
 */
export function plainSentences(summary: Summary, mode: SentenceMode, messages: AppMessages, locale: Locale, formatNumber?: (value: number) => string): PlainSentences | undefined {
  const recent = summary.mostRecent;
  if (recent === undefined) return undefined;
  const dates = { month: formatMonthYear(recent.eventDate, locale), date: formatCalendarDate(recent.eventDate, locale, "long") };
  const report = messages.report;
  if (mode === "total") {
    return {
      count: summary.total,
      sentence: fillText(locale, report.sentence, { count: summary.total, ...dates }, formatNumber),
      supporting: fillText(locale, report.supporting, { count: summary.total, ...dates }, formatNumber),
    };
  }
  const sentence =
    summary.open === 0 && report.sentenceNoneOpen !== undefined ? fillText(locale, report.sentenceNoneOpen, dates, formatNumber) : fillText(locale, report.sentence, { count: summary.open, ...dates }, formatNumber);
  const supporting =
    summary.closed === 0 && report.supportingNoneClosed !== undefined
      ? fillText(locale, report.supportingNoneClosed, dates, formatNumber)
      : fillText(locale, report.supporting, { count: summary.closed, ...dates }, formatNumber);
  return { count: summary.open, sentence, supporting };
}

/** The address hash that shows exactly the records behind a question or an AI sentence (S11, requirement 8.7). */
export function focusedRecordsHash(ids: readonly string[]): string {
  return `#records=${encodeJson(ids)}`;
}

/** What the hash asks the records part to show: the full list (`#all-records`), some records (`#records=…`), or neither. */
export function recordsFocus(hash: string): { all: boolean; ids?: string[] } {
  const text = hash.startsWith("#") ? hash.slice(1) : hash;
  if (text === ALL_RECORDS_ID) return { all: true };
  if (!text.startsWith("records=")) return { all: false };
  const value = decodeJson(text.slice("records=".length));
  if (!Array.isArray(value) || value.length === 0 || !value.every((v): v is string => typeof v === "string")) return { all: false };
  return { all: false, ids: [...new Set(value)] };
}

/** The rows a focus selects, in list order. IDs not in the report are ignored; none left means no focus. */
export function focusedRows(rows: readonly RecordView[], ids: readonly string[] | undefined): RecordView[] | undefined {
  if (ids === undefined) return undefined;
  const wanted = new Set(ids);
  const chosen = rows.filter((r) => wanted.has(r.record.id));
  return chosen.length === 0 ? undefined : chosen;
}
