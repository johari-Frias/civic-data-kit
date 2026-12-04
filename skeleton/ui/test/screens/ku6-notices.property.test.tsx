/**
 * Property KU6 (kit-ui task 7.3; requirements 14.3, 14.4, 16.1 to 16.3, 17.1, 17.2): for any dataset states, the stale
 * notice appears exactly when a covered dataset is stale; the snapshot notice exactly when a dataset was read from a
 * snapshot, with the earliest snapshot date; the incomplete notice exactly when the report is not complete, holds
 * records and some dataset could not be read, naming each one; the address-spelling note exactly when a dataset has
 * that problem. Checked on the notices and on the report as rendered.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { datasetName } from "../../src/screens/logic/datasets";
import { reportNotices } from "../../src/screens/logic/notices";
import { reportView } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const { cities } = citiesOf("lease-check");
const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

describe("KU6: notices follow the dataset states", () => {
  it("each notice appears exactly when its condition holds, with the right values", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), ({ city, report }) => {
        const nameOf = (key: string): string => datasetName(leaseEn, city.city, city.mappings.find((m) => m.datasetKey === key) as (typeof city.mappings)[number], "en");
        const notices = reportNotices(report, nameOf);
        const kinds = notices.map((n) => n.kind);
        expect(new Set(kinds).size).toBe(kinds.length);

        const coveredStale = report.datasets.filter((d) => d.covered && d.stale);
        expect(kinds.includes("stale")).toBe(coveredStale.length > 0);
        const stale = notices.find((n) => n.kind === "stale");
        if (stale?.kind === "stale") {
          const owner = coveredStale.find((d) => d.loadedAt === stale.loadedAt && d.sourceUpdatedAt === stale.sourceUpdatedAt);
          expect(owner).toBeDefined();
          const ref = (d: (typeof coveredStale)[number]): number => Date.parse(d.sourceUpdatedAt ?? (d.loadedAt as string));
          for (const d of coveredStale) expect(ref(owner as (typeof coveredStale)[number])).toBeLessThanOrEqual(ref(d));
        }

        const snapshots = report.datasets.filter((d) => d.read === "snapshot").map((d) => Date.parse(d.snapshotTakenAt as string));
        const snapshot = notices.find((n) => n.kind === "snapshot");
        expect(snapshot !== undefined).toBe(snapshots.length > 0);
        if (snapshot?.kind === "snapshot") expect(Date.parse(snapshot.snapshotTakenAt)).toBe(Math.min(...snapshots));

        const uncovered = report.datasets.filter((d) => !d.covered);
        const incomplete = notices.find((n) => n.kind === "incomplete");
        expect(incomplete !== undefined).toBe(!report.complete && report.records.length > 0 && uncovered.length > 0);
        if (incomplete?.kind === "incomplete") expect(incomplete.datasets).toEqual(uncovered.map((d) => nameOf(d.datasetKey)));

        expect(kinds.includes("address-spelling")).toBe(report.datasets.some((d) => d.problems.some((p) => p.code === "address-spelling")));
      }),
      RUNS,
    );
  });

  it("the rendered report shows each notice's title exactly when the notice is due", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages: leaseEn, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
            <ReportFrame config={leaseConfig} messages={leaseEn} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "nyc:test-place:1" }, view }} hash="" onRetry={() => undefined} />
          </UiProvider>,
        );
        const kinds = new Set(view.notices.map((n) => n.kind));
        expect(html.includes(escaped(en["notice.stale.title"]))).toBe(kinds.has("stale"));
        expect(html.includes(escaped(en["notice.snapshot.title"]))).toBe(kinds.has("snapshot"));
        expect(html.includes(escaped(en["notice.incomplete.title"]))).toBe(kinds.has("incomplete"));
        expect(html.includes(escaped(en["notice.addressSpelling.title"]))).toBe(kinds.has("address-spelling"));
      }),
      RUNS,
    );
  });
});
