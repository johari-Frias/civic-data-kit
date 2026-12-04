/**
 * kit-ui task 13.1: the share button of the report's top bar and what it leaves on screen (requirements 26.2 and 26.3,
 * S12), rendered to static markup with Lease Check's configuration, wording and city bundles.
 */
import type { PlaceReport } from "@civic-data-kit/adapters";
import { summarise } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { reportView } from "../../src/screens/logic/report-view";
import { ReportFrame, type ReportPhase } from "../../src/screens/report";
import type { ShareStatus } from "../../src/screens/report/share";
import { citiesOf } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const lease = citiesOf("lease-check");
const nyc = lease.cities.find((c) => c.city.key === "nyc");
if (nyc === undefined) throw new Error("the nyc city is missing");
const URL_SHARED = "https://lease.example.org/report/?city=nyc&place=nyc%3Ahpd-building%3A1";

const records = [{ id: "r1", city: "nyc", datasetKey: "housing-violations", kind: "violation" as const, placeId: "nyc:hpd-building:1", eventDate: "2026-10-05", status: "open" as const, severity: "medium" as const, sourceUrl: "https://records.example.org/r1", loadedAt: "2026-12-03T10:00:00Z" }];
const report: PlaceReport = { records, rejects: [], questions: [], datasets: ["housing-complaints", "housing-violations"].map((datasetKey) => ({ datasetKey, read: "live" as const, covered: true, loadedAt: "2026-12-03T10:00:00Z", stale: false, problems: [] })), stale: false, complete: true };
report.summary = summarise("nyc:hpd-building:1", records, { dataLoadedAt: "2026-12-03T10:00:00Z", stale: false });
report.place = { placeId: "nyc:hpd-building:1", city: "nyc", kind: "building", address: "1 Example Avenue", normalisedAddress: "1 EXAMPLE AVE" };
const ready: ReportPhase = { kind: "ready", target: { city: "nyc", placeId: "nyc:hpd-building:1" }, view: reportView(report, { city: nyc, glossary: [], messages: leaseEn, locale: "en" }) };

function frame(phase: ReportPhase, status?: ShareStatus): string {
  return renderToStaticMarkup(
    <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
      <ReportFrame config={leaseConfig} messages={leaseEn} cities={lease.cities} phase={phase} hash="" onRetry={() => undefined} {...(status === undefined ? {} : { share: { onShare: () => undefined, status } })} />
    </UiProvider>,
  );
}

const shareButton = (html: string): string | undefined => html.match(new RegExp(`<button[^>]*aria-label="${escaped(en["screen.share"])}"[^>]*>`))?.[0];

describe("the share button (requirement 26.2)", () => {
  it("is in the report's top bar once the report is shown", () => {
    const html = frame(ready, { kind: "none" });
    expect(shareButton(html)).toBeDefined();
    expect(html.indexOf(en["screen.share"])).toBeLessThan(html.indexOf("<main"));
    expect(html).not.toContain(escaped(en["notice.linkCopied"]));
    expect(html).not.toContain(escaped(en["screen.share.copyLabel"]));
  });
  it("is not drawn while the report loads, or for a link that points to no place", () => {
    expect(shareButton(frame({ kind: "loading" }, { kind: "none" }))).toBeUndefined();
    expect(shareButton(frame({ kind: "not-found" }, { kind: "none" }))).toBeUndefined();
    expect(shareButton(frame(ready))).toBeUndefined();
  });
});

describe("what the share button leaves on screen (S12)", () => {
  it("says that the link was copied, as a status message above the first card, never printed", () => {
    const html = frame(ready, { kind: "copied" });
    expect(html).toMatch(new RegExp(`<div class="contents print:hidden"><div role="status"[^>]*>.*?${escaped(en["notice.linkCopied"])}`));
    expect(html.indexOf(escaped(en["notice.linkCopied"]))).toBeLessThan(html.indexOf("<main"));
  });
  it("shows the address in a labelled, read-only field to copy by hand when neither works (26.3)", () => {
    const html = frame(ready, { kind: "field", url: URL_SHARED });
    const label = html.match(/<label[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/label>/);
    expect(label?.[2]).toBe(escaped(en["screen.share.copyLabel"]));
    const input = html.match(new RegExp(`<input id="${label?.[1]}"[^>]*>`))?.[0] ?? "";
    expect(input).toContain('type="url"');
    expect(input).toMatch(/readOnly=""/i);
    expect(input).toContain(`value="${escaped(URL_SHARED)}"`);
    expect(html.indexOf("data-share=\"field\"")).toBeLessThan(html.indexOf("<main"));
  });
});
