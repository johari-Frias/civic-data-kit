/**
 * kit-ui task 12.3: the save action of S2 on the report and the Saved screen (S5), rendered to static markup with
 * both apps' real configuration, wording and city bundles (requirements 12.1, 12.3, 12.4 and 12.5).
 */
import type { PlaceReport } from "@civic-data-kit/adapters";
import { summarise } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { reportHref } from "../../src/screens/address";
import { HomeScreen } from "../../src/screens/home";
import { reportView } from "../../src/screens/logic/report-view";
import { savedTitle, type SavedPlace } from "../../src/screens/logic/saved-store";
import { ReportFrame } from "../../src/screens/report";
import { placeToSave } from "../../src/screens/report/actions";
import { SavedList, SavedScreen, type SavedPhase } from "../../src/screens/saved";
import { citiesOf } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const NOW = new Date("2026-12-04T00:00:00Z");
const lease = citiesOf("lease-check");
const inspection = citiesOf("inspection-finder");
const cityNames = new Map([
  ["nyc", "New York City"],
  ["chicago", "Chicago"],
]);

const render = (node: React.ReactNode): string => renderToStaticMarkup(
  <UiProvider locale="en" now={() => NOW}>
    {node}
  </UiProvider>,
);

const list = (phase: SavedPhase): string => render(<SavedList phase={phase} cityNames={cityNames} onRemove={() => undefined} />);

const building: SavedPlace = { city: "nyc", placeId: "nyc:hpd-building:31602", address: "411 WEST 24 STREET", savedAt: "2026-12-04T10:00:00.000Z" };
const business: SavedPlace = { city: "chicago", placeId: "chicago:license:2939260", address: "1800 N LINCOLN AVE", tradeName: "AMERICANO 1816", savedAt: "2026-12-03T09:00:00.000Z" };
const addrPlace: SavedPlace = { city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: { "housing-violations": [{ column: "housenumber", value: "12" }] }, address: "12 MAIN ST", savedAt: "2026-12-02T09:00:00.000Z" };

describe("SavedList (S5)", () => {
  it("shows nothing until the browser's storage is read", () => {
    expect(list({ kind: "reading" })).toBe("");
  });
  it("says that no places are saved and how to save one (12.4)", () => {
    const html = list({ kind: "ready", places: [] });
    expect(html).toContain(escaped(en["screen.saved.empty"]));
    expect(html).not.toContain("<button");
  });
  it("says that saving is not available, as a status message (12.5)", () => {
    const html = list({ kind: "unavailable" });
    expect(html).toContain(escaped(en["notice.savingUnavailable"]));
    expect(html).toContain('role="status"');
  });
  it("lists every place in the order given, each with its name, city, saved date, report link and Remove button (12.3)", () => {
    const html = list({ kind: "ready", places: [building, business, addrPlace] });
    const order = [building, business, addrPlace].map((p) => html.indexOf(`data-saved="${escaped(p.placeId)}"`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const p of [building, business, addrPlace]) {
      const target = p.match === undefined ? { city: p.city, placeId: p.placeId } : { city: p.city, placeId: p.placeId, match: p.match };
      expect(html).toContain(`href="${escaped(reportHref(target))}"`);
    }
    // a business: its trade name is the row's heading and its address follows
    expect(html).toContain(`>${escaped("AMERICANO 1816")}</h2><p class="font-body text-meta text-text-muted [overflow-wrap:anywhere]">1800 N LINCOLN AVE</p>`);
    expect(html).toContain(">New York City<");
    expect(html).toContain(">Chicago<");
    expect(html).toContain(`dateTime="${building.savedAt}"`);
    expect(html).toContain("Saved Dec 4, 2026");
    expect(html.match(/data-action="remove"/g)?.length).toBe(3);
    // each Remove button names its place for screen readers
    expect(html).toContain(`${escaped(en["screen.saved.remove"])}<span class="sr-only"> 411 WEST 24 STREET</span>`);
    expect(html.match(new RegExp(escaped(en["screen.results.seeReport"]), "g"))?.length).toBe(3);
  });
});

describe("SavedScreen", () => {
  for (const app of [
    { name: "lease-check", config: leaseConfig, messages: leaseEn, bundles: lease.bundles },
    { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn, bundles: inspection.bundles },
  ]) {
    it(`${app.name}: the report top bar with the title, the footer, and no place in the static page`, () => {
      const html = render(<SavedScreen config={app.config} messages={app.messages} bundles={app.bundles} />);
      expect(html).toContain(`<h1 class="min-w-0 flex-1 text-center font-heading text-screen-title text-text">${escaped(en["screen.saved.title"])}</h1>`);
      expect(html).toContain(escaped(en["footer.disclaimer"]));
      expect(html).toContain('href="/method/"');
      expect(html).not.toContain("data-saved=");
      // the city's terms are shown on Home, reports and Glossary only (requirement 28.2)
      expect(html).not.toContain(escaped(en["footer.cityDisclaimer"].split("{")[0] as string));
    });
  }
  it("has the page title Saved places", () => {
    expect(savedTitle("en")).toBe("Saved places");
  });
});

describe("the link to the Saved screen", () => {
  it("is on Home, after the link to Method and sources", () => {
    const html = render(<HomeScreen config={leaseConfig} messages={leaseEn} bundles={lease.bundles} />);
    expect(html.indexOf('href="/saved/"')).toBeGreaterThan(html.indexOf('href="/method/"'));
    expect(html).toContain(`>${escaped(en["screen.saved.link"])}</a>`);
  });
});

describe("the save action on the report (S2)", () => {
  const nyc = lease.cities.find((c) => c.city.key === "nyc");
  if (nyc === undefined) throw new Error("the nyc city is missing");
  const records = [{ id: "r1", city: "nyc", datasetKey: "housing-violations", kind: "violation" as const, placeId: "nyc:hpd-building:1", eventDate: "2026-10-05", status: "open" as const, severity: "medium" as const, sourceUrl: "https://records.example.org/r1", loadedAt: "2026-12-03T10:00:00Z" }];
  const report = (withPlace: boolean): PlaceReport => {
    const r: PlaceReport = { records, rejects: [], questions: [], datasets: ["housing-complaints", "housing-violations"].map((datasetKey) => ({ datasetKey, read: "live" as const, covered: true, loadedAt: "2026-12-03T10:00:00Z", stale: false, problems: [] })), stale: false, complete: true };
    r.summary = summarise("nyc:hpd-building:1", records, { dataLoadedAt: "2026-12-03T10:00:00Z", stale: false });
    if (withPlace) r.place = { placeId: "nyc:hpd-building:1", city: "nyc", kind: "building", address: "1 Example Avenue", normalisedAddress: "1 EXAMPLE AVE" };
    return r;
  };
  const frame = (withPlace: boolean): string => {
    const view = reportView(report(withPlace), { city: nyc, glossary: [], messages: leaseEn, locale: "en" });
    return render(<ReportFrame config={leaseConfig} messages={leaseEn} cities={lease.cities} phase={{ kind: "ready", target: { city: "nyc", placeId: "nyc:hpd-building:1" }, view }} hash="" onRetry={() => undefined} />);
  };

  it("follows the address card as a toggle button reading Save, waiting until the browser's storage is read", () => {
    const html = frame(true);
    const save = html.match(/<button[^>]*data-action="save"[^>]*>.*?<\/button>/)?.[0] ?? "";
    expect(save).toContain(`aria-pressed="false"`);
    expect(save).toContain(`>${escaped(en["screen.save.save"])}</span>`);
    expect(save).toContain("disabled");
    expect(html.indexOf('data-report-actions=""')).toBeGreaterThan(html.indexOf("1 Example Avenue"));
    // the row never prints (requirement 27.4)
    expect(html).toMatch(/class="[^"]*print:hidden[^"]*" data-report-actions=""/);
  });
  it("is left out of a report without a place (S8)", () => {
    expect(frame(false)).not.toContain("data-report-actions");
  });
  it("keeps only the target, the address and a business's trade name (12.2)", () => {
    const place = { placeId: "chicago:license:1", city: "chicago", kind: "business" as const, address: "1 A ST", normalisedAddress: "1 A ST", tradeName: "CAFE", locality: "Chicago", lat: 41, lon: -87 };
    expect(placeToSave({ city: "chicago", placeId: "chicago:license:1" }, place)).toEqual({ city: "chicago", placeId: "chicago:license:1", address: "1 A ST", tradeName: "CAFE" });
    const m = { "housing-violations": [{ column: "housenumber", value: "12" }] };
    expect(placeToSave({ city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: m }, { placeId: "nyc:addr:12 MAIN ST", city: "nyc", kind: "building", address: "12 MAIN ST", normalisedAddress: "12 MAIN ST", tradeName: "x" })).toEqual({ city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: m, address: "12 MAIN ST" });
  });
});
