/**
 * Property KU5 (kit-ui task 7.11; requirements 14.1, 14.2, 25.3): for any report, the fixed empty-state sentence
 * appears exactly when the report is complete and has no records; an incomplete report names every dataset that could
 * not be read and, with no records, offers to try again. Checked on the whole report as rendered, for both apps.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { datasetName } from "../../src/screens/logic/datasets";
import { reportView } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn },
] as const;

describe.each(apps)("KU5: no false \"nothing found\" on the $name report", ({ config, messages }) => {
  const { cities } = citiesOf(config.app);
  // Each case renders a whole report, so 200 cases can pass 5 s when the full suite runs; the timeout is the other property tests' 60 s.
  it("says nothing was found exactly when every source was read and there are no records", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), fc.constantFrom("", "#all-records"), ({ city, report }, hash) => {
        const view = reportView(report, { city, glossary: [], messages, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
            <ReportFrame config={config} messages={messages} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash={hash} onRetry={() => undefined} />
          </UiProvider>,
        );
        const none = report.records.length === 0;
        expect(html.includes(escaped(en["empty.none"]))).toBe(report.complete && none);
        const uncovered = report.datasets.filter((d) => !d.covered);
        for (const d of uncovered) {
          const name = datasetName(messages, city.city, city.mappings.find((m) => m.datasetKey === d.datasetKey) as (typeof city.mappings)[number], "en");
          expect(html).toContain(escaped(name));
        }
        expect(html.includes(escaped(en["empty.retry"]))).toBe(!report.complete && none);
        if (none) expect(html).not.toContain("data-record=");
      }),
      RUNS,
    );
  });

  it("holds for reports with no records, complete or not", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities, { records: "none" }), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en">
            <ReportFrame config={config} messages={messages} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash="" onRetry={() => undefined} />
          </UiProvider>,
        );
        expect(html.includes(escaped(en["empty.none"]))).toBe(report.complete);
        expect(html.includes(escaped(en["empty.incomplete.title"]))).toBe(!report.complete);
        // The empty state replaces the summary and record parts.
        expect(html).not.toContain('data-part="summary"');
        expect(html).not.toContain('data-part="open-records"');
        expect(html).toContain('data-part="empty"');
      }),
      RUNS,
    );
  });
});
