/**
 * kit-ui tasks 7.1, 7.5 to 7.7, 7.9 and 7.10: the report screen's phases, parts and states, rendered to static markup
 * with both apps' real configuration, wording and city bundles (requirements 4.5, 5.3, 5.5, 7.1 to 7.9, 8.1 to 8.5,
 * 9.1 to 9.4, 13.1, 14.1 to 14.4, 15.1 to 15.3, 17.4, 23.2).
 */
import type { DataDriver, PlaceReport } from "@civic-data-kit/adapters";
import { ok, summarise, type CivicRecord } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { reportHref } from "../../src/screens/address";
import type { AppConfig } from "../../src/screens/config";
import { liveDriverOf } from "../../src/screens/data";
import { focusedRecordsHash, glossaryOf, plainSentences, recordsFocus, reportView, type ReportView } from "../../src/screens/logic/report-view";
import { readReport, renderedParts, ReportFrame, ReportScreen, reportTitle, targetOf, type ReportPhase } from "../../src/screens/report";
import { citiesOf } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const lease = citiesOf("lease-check");
const inspection = citiesOf("inspection-finder");
const nyc = lease.cities.find((c) => c.city.key === "nyc");
if (nyc === undefined) throw new Error("the nyc city is missing");
const NOW = new Date("2026-12-04T00:00:00Z");

function record(id: string, datasetKey: string, status: CivicRecord["status"], eventDate: string, extra: Partial<CivicRecord> = {}): CivicRecord {
  return { id, city: "nyc", datasetKey, kind: datasetKey === "housing-complaints" ? "complaint" : "violation", placeId: "nyc:hpd-building:1", eventDate, status, severity: "medium", sourceSeverityLabel: "B", sourceUrl: `https://records.example.org/${id}`, loadedAt: "2026-12-03T10:00:00Z", ...extra };
}

function reportOf(records: CivicRecord[], options: { complete?: boolean; place?: boolean; uncovered?: string; spelling?: boolean } = {}): PlaceReport {
  const datasets = ["housing-complaints", "housing-violations"].map((datasetKey) =>
    datasetKey === options.uncovered
      ? { datasetKey, read: "none" as const, covered: false, stale: false, problems: [{ code: "timeout" as const, message: "timeout" }] }
      : { datasetKey, read: "live" as const, covered: true, loadedAt: "2026-12-03T10:00:00Z", stale: false, problems: options.spelling === true ? [{ code: "address-spelling" as const, message: "spelling" }] : [] },
  );
  const report: PlaceReport = { records, rejects: [], questions: [], datasets, stale: false, complete: options.complete ?? (options.uncovered === undefined && options.spelling !== true) };
  report.summary = summarise("nyc:hpd-building:1", records, { dataLoadedAt: "2026-12-03T10:00:00Z", stale: false });
  if (options.place !== false) report.place = { placeId: "nyc:hpd-building:1", city: "nyc", kind: "building", address: "1 Example Avenue", normalisedAddress: "1 EXAMPLE AVE", locality: "Manhattan" };
  return report;
}

const records = [
  record("a1", "housing-violations", "open", "2026-10-05", { description: "Repair the broken window" }),
  record("a2", "housing-violations", "closed", "2025-03-01"),
  record("a3", "housing-complaints", "open", "2026-11-20"),
  record("a4", "housing-complaints", "other", "2024-01-15"),
];

function viewOf(report: PlaceReport): ReportView {
  return reportView(report, { city: nyc as NonNullable<typeof nyc>, glossary: [], messages: leaseEn, locale: "en" });
}

function frame(phase: ReportPhase, hash = "", config: AppConfig = leaseConfig, messages = leaseEn, cities = lease.cities): string {
  return renderToStaticMarkup(
    <UiProvider locale="en" now={() => NOW}>
      <ReportFrame config={config} messages={messages} cities={cities} phase={phase} hash={hash} onRetry={() => undefined} />
    </UiProvider>,
  );
}
const target = { city: "nyc", placeId: "nyc:hpd-building:1" };

describe("ReportScreen", () => {
  it.each([
    ["lease-check", leaseConfig, leaseEn, lease.bundles],
    ["inspection-finder", inspectionConfig, inspectionEn, inspection.bundles],
  ] as const)("renders the loading state first for %s, with the title as the one top-level heading", (_, config, messages, bundles) => {
    const html = renderToStaticMarkup(
      <UiProvider locale="en">
        <ReportScreen config={config} messages={messages} bundles={bundles} />
      </UiProvider>,
    );
    expect(html).toContain(escaped(en["loading.message"]));
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(`${escaped(messages.report.title)}</h1>`);
    expect(html).toContain(escaped(en["footer.disclaimer"]));
    expect(html).toContain('href="/method/"');
    expect(html).not.toContain(escaped(en["screen.report.shown"]));
  });

  it("fails the build for an invalid configuration", () => {
    expect(() =>
      renderToStaticMarkup(
        <UiProvider locale="en">
          <ReportScreen config={{ ...leaseConfig, siteUrl: "http://x.example" }} messages={leaseEn} bundles={lease.bundles} />
        </UiProvider>,
      ),
    ).toThrow("siteUrl: must be an absolute https URL");
  });
});

describe("renderedParts", () => {
  it("keeps the configured parts in order, and leaves out parts whose switch is off", () => {
    expect(renderedParts(leaseConfig)).toEqual(["address", "summary", "timeline-years", "open-records", "records", "questions", "sources"]);
    expect(renderedParts({ ...leaseConfig, report: { parts: ["ai", "address", "map", "comparison", "ask", "sources"] } })).toEqual(["address", "sources"]);
  });
  it("fails the build for a part this version cannot draw", () => {
    expect(() => renderedParts({ ...leaseConfig, switches: { ...leaseConfig.switches, map: true }, report: { parts: ["address", "map"] } })).toThrow('"map"');
  });
});

describe("targetOf and readReport", () => {
  it("refuses an address that does not name a city of the app, or that the driver would refuse", () => {
    expect(targetOf("", "lease-check", lease.cities)).toBeUndefined();
    expect(targetOf("?city=boston&place=boston:x:1", "lease-check", lease.cities)).toBeUndefined();
    expect(targetOf("?city=nyc&place=chicago:x:1", "lease-check", lease.cities)).toBeUndefined();
    expect(targetOf("?city=nyc&place=nyc:hpd-building:1&utm=x", "lease-check", lease.cities)).toBeUndefined();
    expect(targetOf(reportHref(target).slice("/report/".length), "lease-check", lease.cities)).toEqual(target);
  });

  const ctx = (driver: DataDriver) => ({ driver, app: "lease-check" as const, cities: lease.cities, glossaries: new Map(), messages: leaseEn, locale: "en" as const });
  it("gives the link-not-found state for a refusal, the error state for a thrown error, and the view otherwise", async () => {
    const refusing: DataDriver = { search: async () => ok({ hits: [], datasets: [] }), readPlace: async () => ({ ok: false, problems: [{ path: "placeId", message: "x" }] }) };
    const throwing: DataDriver = { search: refusing.search, readPlace: async () => { throw new Error("boom"); } };
    const working: DataDriver = { search: refusing.search, readPlace: async () => ok(reportOf(records)) };
    expect(await readReport(target, ctx(refusing))).toEqual({ kind: "not-found" });
    expect(await readReport(target, ctx(throwing))).toEqual({ kind: "error", target });
    const ready = await readReport(target, ctx(working));
    expect(ready.kind).toBe("ready");
    expect(await readReport({ city: "boston", placeId: "boston:x:1" }, ctx(working))).toEqual({ kind: "not-found" });
  });

  afterEach(() => vi.unstubAllGlobals());
  it("reads the bundled snapshot through the live driver when the portal does not answer", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    const driver = liveDriverOf(lease.bundles.filter((b) => b.key === "nyc"), leaseConfig);
    const phase = await readReport({ city: "nyc", placeId: "nyc:hpd-building:116247" }, { ...ctx(driver), glossaries: new Map(lease.bundles.map((b) => [b.key, glossaryOf(b.glossary)])) });
    if (phase.kind !== "ready") throw new Error(`expected a report, got ${phase.kind}`);
    expect(phase.view.sources.map((s) => s.read)).toEqual(["snapshot", "snapshot"]);
    expect(phase.view.notices.map((n) => n.kind)).toContain("snapshot");
    expect(phase.view.freshness?.snapshotTakenAt).toBeDefined();
    const html = frame(phase);
    expect(html).toContain(escaped(en["notice.snapshot.title"]));
    expect(html).toContain("Snapshot from ");
    for (const view of phase.view.openRows) expect(html).toContain(`href="${escaped(view.record.sourceUrl)}"`);
  }, 60_000);
});

describe("ReportFrame phases", () => {
  it("shows the link-not-found state with a way back to Home, and no report", () => {
    const html = frame({ kind: "not-found" });
    expect(html).toContain(escaped(en["screen.notFound.title"]));
    expect(html).toContain(escaped(en["screen.notFound.body"]));
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>.*Go to the start/);
    expect(html.match(/<h1\b/g)?.length).toBe(1);
  });
  it("shows the error state with Try again and no technical text", () => {
    const html = frame({ kind: "error", target });
    expect(html).toContain(escaped(en["error.title"]));
    expect(html).toContain(escaped(en["error.retry"]));
    expect(html).not.toMatch(/Error|stack|boom/);
    expect(html).toContain('href="/?city=nyc"');
  });
});

describe("the Lease Check report", () => {
  const view = viewOf(reportOf(records));
  const html = frame({ kind: "ready", target, view });
  it("makes the address the one top-level heading and keeps the title in the top bar", () => {
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain("1 Example Avenue</h1>");
    expect(html).toContain(`>${escaped(leaseEn.report.title)}</p>`);
  });
  it("shows the counts, the most recent date and when the data was loaded", () => {
    expect(html).toContain(">2 open<");
    expect(html).toContain(">1 closed<");
    expect(html).toContain(">1 other status<");
    expect(html).toContain('dateTime="2026-11-20"');
    expect(html).toContain('dateTime="2026-12-03T10:00:00Z"');
    expect(html).toContain(escaped("2 things are still open here."));
    expect(html).toContain(escaped("The city lists 1 record here as closed. The most recent record is from November 2026."));
    expect(html).toContain(escaped("City's label: B"));
  });
  it("lists the open records newest first, links to the full list, and hides the full list until asked", () => {
    const ids = [...html.matchAll(/data-record="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["a3", "a1"]);
    expect(html).toContain('href="#all-records"');
    expect(html).toContain(escaped("See all 4 reports"));
    expect(html).not.toContain('id="all-records"');
    expect(html).toContain(`${escaped(en["record.cityWrote"])} <span data-official="">Repair the broken window</span>`);
  });
  it("shows the full list with filters when the address asks for it", () => {
    const all = frame({ kind: "ready", target, view }, "#all-records");
    expect(all).toContain('id="all-records"');
    expect([...all.matchAll(/data-record="([^"]+)"/g)].map((m) => m[1])).toEqual(["a3", "a1", "a3", "a1", "a2", "a4"]);
    expect(all).toContain(escaped(en["filters.showing"].replace("{shown}", "4").replace("{total}", "4")));
  });
  it("shows only the focused records, with a way back to all of them", () => {
    const focused = frame({ kind: "ready", target, view }, focusedRecordsHash(["a2", "zz"]));
    expect(focused).toContain(escaped("Showing 1 record behind this."));
    expect(focused).toContain(escaped(en["screen.focused.showAll"]));
  });
  it("lists every source with its name, how it was read, when it was loaded, its link and the city's notice", () => {
    expect(html).toContain('id="sources"');
    expect(html).toContain(escaped(en["screen.sources.heading"]));
    for (const name of ["Housing complaints", "Housing violations"]) expect(html).toContain(`>${name}</p>`);
    expect(html).toContain(escaped(en["screen.sources.live"]));
    expect(html).toContain('href="https://data.cityofnewyork.us/d/wvxf-dwi5"');
    const notice = nyc?.mappings.find((m) => m.datasetKey === "housing-violations")?.notice as string;
    expect(html).toContain(`${escaped(en["record.cityWrote"])} <span data-official="">${escaped(notice)}</span>`);
    expect(html).toContain('href="#sources"');
  });
  it("announces that the report is shown, and ends with the disclaimer and the city's terms", () => {
    expect(html).toContain(escaped(en["screen.report.shown"]));
    expect(html).toContain(escaped(en["footer.disclaimer"]));
    expect(html).toContain(escaped(`The city wrote: ${nyc?.city.terms.disclaimer ?? ""}`));
  });
  it("renders no part behind a switch while every switch is off", () => {
    expect(html).not.toContain(escaped(en["ai.label"]));
    expect(html).not.toMatch(/hreflang/i);
    expect(html).not.toContain(escaped(en["comparison.heading"]));
  });
});

describe("empty, incomplete and no-place reports", () => {
  it("says nothing was found, with the datasets searched, only for a complete report", () => {
    const html = frame({ kind: "ready", target, view: viewOf(reportOf([])) });
    expect(html).toContain(escaped(en["empty.none"]));
    expect(html).toContain(escaped("Housing complaints, loaded"));
    expect(html).not.toContain('data-part="summary"');
    expect(html).toContain('id="sources"');
  });
  it("never says nothing was found when a source could not be read, names it and offers to try again", () => {
    const html = frame({ kind: "ready", target, view: viewOf(reportOf([], { uncovered: "housing-violations" })) });
    expect(html).not.toContain(escaped(en["empty.none"]));
    expect(html).toContain(escaped("Housing violations: could not be read"));
    expect(html).toContain(escaped(en["empty.retry"]));
  });
  it("shows records with a notice when a source could not be read", () => {
    const html = frame({ kind: "ready", target, view: viewOf(reportOf(records.filter((r) => r.datasetKey === "housing-complaints"), { uncovered: "housing-violations" })) });
    expect(html).toContain(escaped(en["notice.incomplete.title"]));
    expect(html).toContain(escaped("Not read: Housing violations."));
    expect(html).not.toContain(escaped(en["empty.none"]));
  });
  it("says that other spellings of the address were not read", () => {
    const html = frame({ kind: "ready", target, view: viewOf(reportOf(records, { spelling: true })) });
    expect(html).toContain(escaped(en["notice.addressSpelling.title"]));
    expect(html).not.toContain(escaped(en["notice.incomplete.title"]));
  });
  it("leaves out the address card without a place, and the title is the top-level heading (S8)", () => {
    const html = frame({ kind: "ready", target, view: viewOf(reportOf([], { place: false, uncovered: "housing-violations" })) });
    expect(html).not.toContain("1 Example Avenue");
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(`${escaped(leaseEn.report.title)}</h1>`);
    expect(html.indexOf(escaped(en["empty.incomplete.title"]))).toBeLessThan(html.indexOf('id="sources"'));
  });
});

describe("the Inspection Finder report", () => {
  it("shows the full list without asking, and the sentence counts every record", () => {
    const view = viewOf(reportOf(records));
    const html = frame({ kind: "ready", target, view }, "", inspectionConfig, inspectionEn, lease.cities);
    expect(html).toContain('id="all-records"');
    expect(html).toContain(escaped("The city has 4 inspection records for this place."));
    expect(html).toContain(escaped("The most recent inspection was on November 20, 2026."));
  });
});

describe("report-view helpers", () => {
  it("writes the Lease Check sentences for none open and none closed", () => {
    const summary = summarise("nyc:hpd-building:1", [record("b1", "housing-violations", "other", "2026-02-03")], { dataLoadedAt: "2026-12-03T10:00:00Z", stale: false });
    expect(plainSentences(summary, "open", leaseEn, "en")).toEqual({ count: 0, sentence: "Nothing on record is still open here.", supporting: "The city lists no records here as closed. The most recent record is from February 2026." });
    expect(plainSentences(summarise("p", [], { dataLoadedAt: "2026-12-03T10:00:00Z", stale: false }), "open", leaseEn, "en")).toBeUndefined();
  });
  it("reads the records hash", () => {
    expect(recordsFocus("#all-records")).toEqual({ all: true });
    expect(recordsFocus(focusedRecordsHash(["a", "b", "a"]))).toEqual({ all: false, ids: ["a", "b"] });
    for (const hash of ["", "#records=", "#records=%%%", "#other", focusedRecordsHash([]).replace("W10", "e30")]) expect(recordsFocus(hash).ids).toBeUndefined();
  });
  it("titles the page with the place, the report title and the app", () => {
    const view = viewOf(reportOf(records));
    expect(reportTitle(view, leaseEn)).toBe("1 Example Avenue · Building check · Lease Check");
    expect(reportTitle(undefined, leaseEn)).toBe("Building check · Lease Check");
    const business = viewOf({ ...reportOf(records), place: { placeId: "nyc:x:1", city: "nyc", kind: "business", address: "2 Example Street", normalisedAddress: "2 EXAMPLE ST", tradeName: "Example Cafe" } });
    expect(reportTitle(business, inspectionEn)).toBe("Example Cafe · Inspection check · Inspection Finder");
  });
  it("refuses a glossary entry that fails the schema", () => {
    expect(() => glossaryOf([{ datasetKey: "x" }])).toThrow("glossary entry 0");
  });
});
