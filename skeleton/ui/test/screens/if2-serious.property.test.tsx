/**
 * Property IF2: serious violations (inspection-finder task 10.2, design.md "Correctness properties", requirements 8.1
 * to 8.3).
 *
 * For any records, the serious list holds exactly the records with shared severity `high`, newest first, each once;
 * the "none" sentence appears exactly when the list is empty and the report is complete. Checked on `seriousOf` and on
 * the whole Inspection Finder report as rendered, for every city of the app. A report with no records has no serious
 * part at all: the empty or incomplete state replaces the record parts (kit-ui property KU5), so the sentence is
 * checked on reports with records. Each serious row shows its date, the city's own label beside the shared severity,
 * and the link to its official record (8.1, 8.4). A city whose mapping publishes no severity (rule `none`) gives every
 * record `unknown`, so its serious list is empty and nothing is invented.
 */
import { CivicRecordSchema, type CivicRecord } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { newestFirst, reportView } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { seriousOf } from "../../src/screens/report/inspections";
import { citiesOf, reportArb, RUNS, type ReportCase } from "./report-arbitraries";

const { cities } = citiesOf("inspection-finder");
const NONE = inspectionEn.parts?.serious?.none as string;
const HEADING = inspectionEn.parts?.serious?.heading as string;

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

function render({ city, report }: ReportCase): string {
  const view = reportView(report, { city, glossary: [], messages: inspectionEn, locale: "en" });
  return renderToStaticMarkup(
    <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
      <ReportFrame config={inspectionConfig} messages={inspectionEn} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash="" onRetry={() => undefined} />
    </UiProvider>,
  );
}

/** The serious part's markup, or undefined when the report has none. It ends where the next part starts. */
function seriousPart(html: string): string | undefined {
  const start = html.indexOf('data-part="serious"');
  if (start < 0) return undefined;
  const next = html.indexOf("data-part=", start + 1);
  return html.slice(start, next < 0 ? undefined : next);
}

/** The ids of the rows in a piece of markup, in order. */
const rowIds = (html: string): string[] => [...html.matchAll(/data-record="([^"]*)"/g)].map((m) => (m[1] as string).replaceAll("&amp;", "&"));

const recordsArb: fc.Arbitrary<CivicRecord[]> = reportArb(cities).map(({ report }) => report.records);

describe("Property IF2: serious violations", () => {
  it("seriousOf keeps exactly the records with severity high, newest first, each once, in any input order", () => {
    fc.assert(
      fc.property(recordsArb, fc.boolean(), (records, reversed) => {
        const input = reversed ? [...records].reverse() : records;
        const serious = seriousOf(input);
        const expected = records.filter((r) => r.severity === "high").sort(newestFirst);
        expect(serious.map((r) => r.id)).toEqual(expected.map((r) => r.id));
        expect(new Set(serious.map((r) => r.id)).size).toBe(serious.length);
        for (const r of serious) expect(CivicRecordSchema.parse(r)).toEqual(r);
        expect(seriousOf([...input].reverse()).map((r) => r.id)).toEqual(serious.map((r) => r.id));
      }),
      RUNS,
    );
  });

  it("the report lists exactly those records, and says none are marked serious exactly when the list is empty and the report is complete", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities, { records: "some" }), (c) => {
        const html = render(c);
        const part = seriousPart(html);
        const expected = seriousOf(c.report.records);
        if (expected.length === 0 && !c.report.complete) {
          // Requirement 8.3: an incomplete report never says there are no serious violations.
          expect(part).toBeUndefined();
          expect(html).not.toContain(escaped(NONE));
          return;
        }
        expect(part).toBeDefined();
        const markup = part as string;
        expect(markup).toContain(`>${escaped(HEADING)}</h2>`);
        expect(rowIds(markup)).toEqual(expected.map((r) => r.id));
        expect(markup.includes(escaped(NONE))).toBe(expected.length === 0 && c.report.complete);
        expect(html.includes(escaped(NONE))).toBe(expected.length === 0 && c.report.complete);
        for (const record of expected) {
          const row = markup.slice(markup.indexOf(`data-record="${escaped(record.id)}"`));
          const end = row.indexOf("</li>");
          const one = end < 0 ? row : row.slice(0, end);
          expect(one).toContain(`dateTime="${record.eventDate}"`);
          expect(one).toContain(`>${en["severity.high"]}<`);
          if (record.sourceSeverityLabel !== undefined) expect(one).toContain(escaped(en["severity.cityLabel"].replace("{label}", () => record.sourceSeverityLabel as string)));
          expect(one).toContain(`href="${escaped(record.sourceUrl)}"`);
        }
      }),
      RUNS,
    );
  });

  it("a city that publishes no severity has no serious record, and a complete report says none are marked serious", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities, { records: "some" }), (c) => {
        // What a mapping with severity rule "none" gives: every record unknown, with the city's label only where one is published.
        const records = c.report.records.map((r): CivicRecord => ({ ...r, severity: "unknown" }));
        const html = render({ city: c.city, report: { ...c.report, records } });
        expect(seriousOf(records)).toEqual([]);
        const part = seriousPart(html);
        expect(part === undefined ? [] : rowIds(part)).toEqual([]);
        expect(html.includes(escaped(NONE))).toBe(c.report.complete);
      }),
      RUNS,
    );
  });
});
