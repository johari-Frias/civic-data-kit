"use client";
/**
 * The Report screen (kit-ui design.md "Report screen"). Phases:
 * 1. The first render, on the server at build time and in the browser before effects: the shell with the loading
 *    state, so the static page hydrates without a mismatch.
 * 2. The address is read in an effect with `parseReportQuery`. An address that fails, or names no city of the app,
 *    shows the link-not-found state (S7) and makes no request (requirement 5.5).
 * 3. The place is read with `driver.readPlace`. A refusal also shows S7. A thrown error shows the error state with
 *    "Try again", which repeats this step (requirement 15.2). Nothing is logged.
 * 4. The report view is rendered: the notices, then the app's parts in its order.
 * `popstate` repeats steps 2 to 4, so the browser's back and forward buttons show the right report. A part behind a
 * switch is rendered only when `isOn` says so (requirement 2.4); with every switch off none of them is.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DataDriver, LiveCity } from "@civic-data-kit/adapters";
import type { GlossaryEntry } from "@civic-data-kit/core";
import { ErrorState } from "../components/error-state";
import { LoadingState } from "../components/loading-state";
import { Notice } from "../components/notice";
import type { Locale } from "../messages/keys";
import { useUi } from "../provider";
import { parseReportQuery, type ReportTarget } from "./address";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, isOn, type AppConfig, type FeatureSwitch, type ReportPart } from "./config";
import { useCities, useDriver, type CityBundleJson } from "./data";
import { ALL_RECORDS_ID, glossaryOf, recordsFocus, reportView, sentenceMode, SOURCES_ID, type ReportView } from "./logic/report-view";
import { AddressPart, showsAddressCard } from "./report/address";
import { LatestInspectionPart } from "./report/latest-inspection";
import { OpenRecordsPart } from "./report/open-records";
import { QuestionsPart } from "./report/questions";
import { RecordsPart } from "./report/records";
import { SeriousPart } from "./report/serious";
import { TimelineHistoryPart, TimelineYearsPart } from "./report/timeline";
import { SourcesPart } from "./report/sources";
import { ShareStatusView, useShare, type ShareStatus } from "./report/share";
import { shareUrl } from "./logic/share";
import { PrintLayout } from "../components/print-layout";
import { printView } from "./logic/print-view";
import { PrintAction } from "./report/actions";
import { usePrintMedia } from "./report/print";
import { NotFoundState, ReportEmpty } from "./report/states";
import { SummaryPart } from "./report/summary";
import { AppShell, type ShellCity } from "./shell";

export interface ReportScreenProps {
  config: AppConfig;
  messages: AppMessages;
  bundles: readonly CityBundleJson[];
}

/** The page of the static export that shows a report, for the language switch. */
const PATH = "/report/";

/** The switches a part needs: the part is rendered only while every one of them is on (requirements 2.4, 22.1). */
export const PART_SWITCHES: Partial<Record<ReportPart, readonly FeatureSwitch[]>> = {
  ai: ["ai.explain"],
  ask: ["ai.ask"],
  map: ["map"],
  comparison: ["comparison", "warehouse"],
};

/** The parts this version of the screen draws. The others join with the tasks that build them (kit-ui tasks 15, 19 and the app specs). */
export const BUILT_PARTS: readonly ReportPart[] = ["address", "latest-inspection", "summary", "serious", "timeline-years", "timeline-history", "open-records", "records", "questions", "sources"];

/** The parts that show records, which the empty and incomplete states replace when there are none (requirement 14). */
const RECORD_PARTS: readonly ReportPart[] = ["latest-inspection", "summary", "serious", "timeline-years", "timeline-history", "open-records", "records"];

/** The parts of the configuration that are rendered: those whose switches are on. A listed part that is not built fails the build. */
export function renderedParts(config: AppConfig): ReportPart[] {
  const parts = config.report.parts.filter((part) => (PART_SWITCHES[part] ?? []).every((name) => isOn(config, name)));
  const missing = parts.filter((part) => !BUILT_PARTS.includes(part));
  if (missing.length > 0) throw new Error(`The report cannot draw the part${missing.length === 1 ? "" : "s"} ${missing.map((p) => `"${p}"`).join(", ")} yet. Remove ${missing.length === 1 ? "it" : "them"} from report.parts in the app configuration.`);
  return parts;
}

/** What the screen shows (kit-ui design.md "Phases"). */
export type ReportPhase =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; target: ReportTarget }
  | { kind: "ready"; target: ReportTarget; view: ReportView };

/** Step 2: the target an address names, or undefined when it fails or names no city of the app (requirement 5.5). */
export function targetOf(search: string, app: AppConfig["app"], cities: readonly LiveCity[]): ReportTarget | undefined {
  const target = parseReportQuery(search, app);
  return target !== undefined && cities.some((c) => c.city.key === target.city) ? target : undefined;
}

export interface ReadContext {
  driver: DataDriver;
  app: AppConfig["app"];
  cities: readonly LiveCity[];
  /** City key to its glossary entries. */
  glossaries: ReadonlyMap<string, readonly GlossaryEntry[]>;
  messages: AppMessages;
  locale: Locale;
}

/**
 * Step 3: reads the place. A refusal is the link-not-found state; a thrown error, from the driver or from a result that
 * fails the checks, is the error state. No code, stack or message is shown or logged (requirement 15.3).
 */
export async function readReport(target: ReportTarget, ctx: ReadContext): Promise<ReportPhase> {
  const live = ctx.cities.find((c) => c.city.key === target.city);
  if (live === undefined) return { kind: "not-found" };
  try {
    const input = target.match === undefined ? { city: target.city, app: ctx.app, placeId: target.placeId } : { city: target.city, app: ctx.app, placeId: target.placeId, match: target.match };
    const result = await ctx.driver.readPlace(input);
    if (!result.ok) return { kind: "not-found" };
    return { kind: "ready", target, view: reportView(result.value, { city: live, glossary: ctx.glossaries.get(target.city) ?? [], messages: ctx.messages, locale: ctx.locale }) };
  } catch {
    return { kind: "error", target };
  }
}

function shellCityOf(live: LiveCity | undefined): ShellCity | undefined {
  return live === undefined ? undefined : { key: live.city.key, name: live.city.name, terms: live.city.terms };
}

/** The document title once the report is shown: "{address or trade name} · {report title} · {app name}" (kit-ui decision 22). */
export function reportTitle(view: ReportView | undefined, messages: AppMessages): string {
  const place = view?.place;
  const name = place === undefined ? undefined : place.kind === "business" && place.tradeName !== undefined ? place.tradeName : place.address;
  return [name, messages.report.title, messages.appName].filter((part): part is string => part !== undefined).join(" · ");
}

/**
 * True when the address's query string asks for another read: on the first read, and when the query string changed.
 * A change of the hash alone, such as "See all" opening #all-records, keeps the records already read.
 */
export function readsAgain(previousSearch: string | undefined, search: string): boolean {
  return previousSearch === undefined || previousSearch !== search;
}

/**
 * Sets the document title and keeps it until the returned function is called. When a report is shown before React has
 * hydrated the layout's `<title>`, React then writes the build's title ("Inspection Finder") back into it (seen in
 * WebKit with fast answers), so a change to the head that changes the title sets it again.
 */
export function holdTitle(doc: Document, title: string): () => void {
  doc.title = title;
  const observer = new MutationObserver(() => {
    if (doc.title !== title) doc.title = title;
  });
  observer.observe(doc.head, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}

/** True when the full record list is shown: the app has no open list, or the address asks for it (kit-ui design.md "Records"). */
export function recordsShownFor(parts: readonly ReportPart[], hash: string): boolean {
  const focus = recordsFocus(hash);
  return parts.includes("records") && (!parts.includes("open-records") || focus.all || focus.ids !== undefined);
}

export interface ReportFrameProps {
  config: AppConfig;
  messages: AppMessages;
  cities: readonly LiveCity[];
  phase: ReportPhase;
  /** The address's hash, which may show the full list or focus some records. */
  hash: string;
  onRetry: () => void;
  /** The share button and what it left on screen (requirement 26). Given once the report is shown. */
  share?: { onShare: () => void; status: ShareStatus };
  /** True while the page is printed: the report's print layout adds its printed parts (requirement 27). */
  printing?: boolean;
}

/** The screen for one phase: the shell, the notices, the phase's content and the live region. */
export function ReportFrame({ config, messages, cities, phase, hash, onRetry, share, printing = false }: ReportFrameProps): ReactNode {
  const ui = useUi();
  const parts = renderedParts(config);
  const view = phase.kind === "ready" ? phase.view : undefined;
  const target = phase.kind === "ready" || phase.kind === "error" ? phase.target : undefined;
  const city = shellCityOf(target === undefined ? undefined : cities.find((c) => c.city.key === target.city));
  const homeHref = city === undefined ? "/" : `/?city=${encodeURIComponent(city.key)}`;
  const focus = recordsFocus(hash);

  let body: ReactNode;
  if (phase.kind === "loading") body = <LoadingState />;
  else if (phase.kind === "not-found") body = <NotFoundState homeHref={homeHref} />;
  else if (phase.kind === "error") body = <ErrorState onRetry={onRetry} />;
  else {
    // The report on screen, wrapped in its print layout: every record and source printed whatever the filters or the
    // focus, the city's terms, and no control (requirement 27, property KU11).
    const print = printView(phase.view, { appName: messages.appName, ...(city === undefined ? {} : { city }) });
    body = (
      <PrintLayout
        appName={print.appName}
        {...(print.place === undefined ? {} : { place: print.place })}
        {...(print.freshness === undefined ? {} : { freshness: print.freshness })}
        {...(print.cityTerms === undefined ? {} : { cityTerms: print.cityTerms })}
        records={print.records}
        recordsHeading={messages.report.allHeading}
        sources={print.sources}
        printing={printing}
      >
        <ReportBody view={phase.view} parts={parts} messages={messages} app={config.app} target={phase.target} recordsShown={recordsShownFor(parts, hash)} focusIds={focus.ids} hash={hash} onRetry={onRetry} />
      </PrintLayout>
    );
  }

  const shareShown = share !== undefined && share.status.kind !== "none";
  const notices =
    view !== undefined && (view.notices.length > 0 || shareShown) ? (
      <>
        {/* What the share button left: "Link copied." or the field with the address (S12, requirement 26). Never printed. */}
        {shareShown && (
          <div className="contents print:hidden">
            <ShareStatusView status={share.status} />
          </div>
        )}
        {view.notices.map((notice) => (
          <Notice key={notice.kind} {...notice} />
        ))}
      </>
    ) : undefined;

  return (
    <AppShell
      variant="screen"
      config={config}
      messages={messages}
      path={PATH}
      title={messages.report.title}
      titleIsHeading={view === undefined || !parts.includes("address") || !showsAddressCard(view)}
      {...(city === undefined ? {} : { city })}
      showCityTerms
      {...(notices === undefined ? {} : { notices })}
      {...(share === undefined || view === undefined ? {} : { onShare: share.onShare })}
      printFooter={view === undefined}
    >
      {body}
      {/* A polite live region, always on the page, that says what replaced the loading state: the report (requirement
          7.9), the error state or the link-not-found state (requirement 21.4, WCAG 4.1.3). */}
      <p role="status" className="sr-only">
        {phase.kind === "ready" ? ui.t("screen.report.shown") : phase.kind === "error" ? ui.t("error.title") : phase.kind === "not-found" ? ui.t("screen.notFound.title") : ""}
      </p>
    </AppShell>
  );
}

export function ReportScreen({ config: rawConfig, messages: rawMessages, bundles }: ReportScreenProps): ReactNode {
  const ui = useUi();
  // Checked while `next build` prerenders the page, so an invalid configuration or wording fails the build.
  const config = useMemo(() => checkAppConfig(rawConfig), [rawConfig]);
  const messages = useMemo(() => checkAppWording(config, rawMessages), [config, rawMessages]);
  const parts = useMemo(() => renderedParts(config), [config]);
  const cities = useCities(bundles);
  const driver = useDriver(bundles, config);
  const glossaries = useMemo(() => new Map<string, GlossaryEntry[]>(bundles.map((b) => [b.key, glossaryOf(b.glossary)])), [bundles]);
  const [phase, setPhase] = useState<ReportPhase>({ kind: "loading" });
  const [hash, setHash] = useState("");
  const [focusRecords, setFocusRecords] = useState(false);
  // Each read gets a ticket; only the newest read may change the phase.
  const ticket = useRef(0);
  const locale = ui.locale;

  const read = useCallback(
    async (target: ReportTarget): Promise<void> => {
      const mine = ++ticket.current;
      setPhase({ kind: "loading" });
      const next = await readReport(target, { driver, app: config.app, cities, glossaries, messages, locale });
      if (mine === ticket.current) setPhase(next);
    },
    [cities, driver, config.app, glossaries, messages, locale],
  );

  useEffect(() => {
    // The query string of the last read. Following a link to a part of the page (#all-records) fires popstate too,
    // and the same place must not be read again for it.
    let readSearch: string | undefined;
    const open = (): void => {
      setHash(window.location.hash);
      if (!readsAgain(readSearch, window.location.search)) return;
      readSearch = window.location.search;
      const target = targetOf(window.location.search, config.app, cities);
      if (target === undefined) {
        ticket.current += 1;
        setPhase({ kind: "not-found" });
        return;
      }
      void read(target);
    };
    const onHash = (): void => {
      setHash(window.location.hash);
      setFocusRecords(true);
    };
    open();
    window.addEventListener("popstate", open);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("popstate", open);
      window.removeEventListener("hashchange", onHash);
    };
  }, [cities, config.app, read]);

  const view = phase.kind === "ready" ? phase.view : undefined;
  useEffect(() => {
    if (phase.kind === "ready" || phase.kind === "not-found") return holdTitle(document, reportTitle(view, messages));
    return undefined;
  }, [phase.kind, view, messages]);

  // The user followed a link to the full list: move focus to its heading (kit-ui design.md "Records").
  const recordsShown = recordsShownFor(parts, hash);
  useEffect(() => {
    if (!focusRecords || !recordsShown || view === undefined) return;
    setFocusRecords(false);
    document.getElementById(ALL_RECORDS_ID)?.querySelector("h2")?.focus();
  }, [focusRecords, recordsShown, view]);

  const target = phase.kind === "ready" || phase.kind === "error" ? phase.target : undefined;
  const retry = useCallback((): void => {
    if (target === undefined) return;
    // "Try again" leaves the page with the state that held it: focus moves to the main content so it is not lost (WCAG 2.4.3).
    document.getElementById("main")?.focus();
    void read(target);
  }, [read, target]);

  // The share button, once the report is shown: its title and the report address on this origin (requirement 26).
  const shareData = useMemo(
    () => (phase.kind === "ready" && typeof window !== "undefined" ? { title: reportTitle(phase.view, messages), url: shareUrl(window.location.origin, phase.target) } : undefined),
    [phase, messages],
  );
  const { status: shareStatus, share } = useShare(shareData);
  const printing = usePrintMedia();

  return <ReportFrame config={config} messages={messages} cities={cities} phase={phase} hash={hash} onRetry={retry} printing={printing} {...(share === undefined ? {} : { share: { onShare: share, status: shareStatus } })} />;
}

interface ReportBodyProps {
  view: ReportView;
  parts: readonly ReportPart[];
  messages: AppMessages;
  /** The app and the report's address, for the actions under the address card (S2). */
  app: AppConfig["app"];
  target: ReportTarget;
  recordsShown: boolean;
  focusIds: string[] | undefined;
  hash: string;
  onRetry: () => void;
}

/** The app's parts in its order. With no records, the empty or incomplete state takes the place of the record parts. */
function ReportBody({ view, parts, messages, app, target, recordsShown, focusIds, hash, onRetry }: ReportBodyProps): ReactNode {
  const empty = view.rows.length === 0;
  const emptyAt = parts.findIndex((p) => RECORD_PARTS.includes(p));
  const out: ReactNode[] = [];
  const pushEmpty = (): void => {
    out.push(<ReportEmpty key="empty" view={view} onRetry={onRetry} />);
  };
  if (empty && emptyAt < 0 && !parts.includes("address")) pushEmpty();
  parts.forEach((part, i) => {
    if (empty && RECORD_PARTS.includes(part)) {
      if (i === emptyAt) pushEmpty();
      return;
    }
    switch (part) {
      case "address":
        out.push(<AddressPart key={part} view={view} actions={{ app, target, extra: <PrintAction /> }} />);
        if (empty && emptyAt < 0) pushEmpty();
        break;
      case "latest-inspection":
        out.push(<LatestInspectionPart key={part} view={view} />);
        break;
      case "summary":
        out.push(<SummaryPart key={part} view={view} messages={messages} mode={sentenceMode(parts)} {...(parts.includes("sources") ? { sourcesHref: `#${SOURCES_ID}` } : {})} />);
        break;
      case "serious":
        out.push(<SeriousPart key={part} view={view} messages={messages} />);
        break;
      case "timeline-years":
        out.push(<TimelineYearsPart key={part} view={view} />);
        break;
      case "timeline-history":
        out.push(<TimelineHistoryPart key={part} view={view} messages={messages} />);
        break;
      // The lists of records and the sources do not print: the print layout prints every record and every source in
      // full instead, whatever the filters or the focus (requirement 27.2).
      case "open-records":
        out.push(
          <div key={part} className="contents print:hidden">
            <OpenRecordsPart view={view} messages={messages} {...(parts.includes("records") ? { allHref: `#${ALL_RECORDS_ID}` } : {})} />
          </div>,
        );
        break;
      case "records":
        // The key resets the filters when the focus changes.
        if (recordsShown)
          out.push(
            <div key={`${part}:${hash}`} className="contents print:hidden">
              <RecordsPart view={view} messages={messages} {...(focusIds === undefined ? {} : { focusIds })} />
            </div>,
          );
        break;
      case "questions":
        out.push(<QuestionsPart key={part} view={view} messages={messages} />);
        break;
      case "sources":
        out.push(
          <div key={part} className="contents print:hidden">
            <SourcesPart view={view} />
          </div>,
        );
        break;
      default:
        // `renderedParts` lets only built parts through.
        break;
    }
  });
  return <>{out}</>;
}
