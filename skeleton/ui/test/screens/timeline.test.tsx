/**
 * kit-ui task 15.1 (requirements 7.8 and 23.5): the timeline parts. `timeline-years` draws the "Reports by year" chart
 * from `summary.byYear`, with a screen-reader table holding every year from the first to the last and its count;
 * `timeline-history` draws the dated events newest first as an ordered list of dated items, one per date, with the
 * results as published (or the reviewed titles when the city published none that day), the grades, the number of
 * records and the official record. Both are checked for any report, on the whole report as rendered; with no records
 * neither is drawn. The app configurations here list the parts for the test only: each app adds them in its own task.
 */
import type { CivicRecord, GlossaryEntry } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import type { LiveCity, PlaceReport } from "@civic-data-kit/adapters";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { checkAppWording, type AppMessages } from "../../src/screens/app-messages";
import type { AppConfig } from "../../src/screens/config";
import { reportView } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { historyItems } from "../../src/screens/report/timeline";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const lease = citiesOf("lease-check").cities;
const inspection = citiesOf("inspection-finder").cities;
const HISTORY = "Dated events";
const yearsConfig: AppConfig = { ...leaseConfig, report: { parts: ["address", "summary", "timeline-years", "open-records", "records", "sources"] } };
const historyConfig: AppConfig = { ...inspectionConfig, report: { parts: ["address", "summary", "timeline-history", "records", "sources"] } };
const historyEn: AppMessages = { ...inspectionEn, parts: { ...inspectionEn.parts, history: { heading: HISTORY } } };

function render(config: AppConfig, messages: AppMessages, cities: readonly LiveCity[], city: LiveCity, report: PlaceReport, glossary: GlossaryEntry[] = []): string {
  const view = reportView(report, { city, glossary, messages, locale: "en" });
  return renderToStaticMarkup(
    <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
      <ReportFrame config={config} messages={messages} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash="#all-records" onRetry={() => undefined} />
    </UiProvider>,
  );
}

/** A part's markup, up to the next part. */
function partOf(html: string, name: string): string | undefined {
  const start = html.indexOf(`data-part="${name}"`);
  if (start < 0) return undefined;
  const next = html.indexOf("data-part=", start + 1);
  return html.slice(start, next < 0 ? undefined : next);
}

/** The screen-reader table's rows: year and count. */
const tableRows = (html: string): Array<{ year: number; count: number }> =>
  [...html.matchAll(/<tr><th scope="row">(\d+)<\/th><td>([\d,]+)<\/td><\/tr>/g)].map((m) => ({ year: Number(m[1]), count: Number((m[2] as string).replaceAll(",", "")) }));

/** Records with results and grades as cities publish them, on few dates so that several share one. */
const withResults = (records: readonly CivicRecord[]): fc.Arbitrary<CivicRecord[]> =>
  fc.tuple(...records.map(() => fc.record({ result: fc.option(fc.constantFrom("Pass", "Fail", "Pass w/ Conditions"), { nil: undefined }), grade: fc.option(fc.constantFrom("A", "B", "90+ (Green)"), { nil: undefined }), day: fc.constantFrom("2024-02-01", "2025-07-07", "2026-01-22") }))).map((extra) =>
    records.map((r, i) => {
      const { result, grade, day } = extra[i] as { result?: string; grade?: string; day: string };
      const out: CivicRecord = { ...r, eventDate: day };
      if (result !== undefined) out.result = result;
      if (grade !== undefined) out.grade = grade;
      return out;
    }),
  );

describe("timeline-years", () => {
  it("draws the chart from summary.byYear: every year from the first to the last, gaps at 0, adding up to the records", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(lease, { records: "some" }), ({ city, report }) => {
        const html = render(yearsConfig, leaseEn, lease, city, report);
        const part = partOf(html, "timeline-years");
        const byYear = report.summary?.byYear ?? [];
        if (byYear.length === 0) {
          expect(part).toBeUndefined();
          return;
        }
        expect(part).toBeDefined();
        const markup = part as string;
        expect(markup).toContain(`>${en["screen.report.byYear"]}</h2>`);
        expect(markup).toContain(`<caption>${en["screen.report.byYear"]}</caption>`);
        const rows = tableRows(markup);
        const years = byYear.map((y) => y.year);
        const first = Math.min(...years);
        const last = Math.max(...years);
        expect(rows.map((r) => r.year)).toEqual(Array.from({ length: last - first + 1 }, (_, i) => first + i));
        for (const row of rows) expect(row.count).toBe(byYear.find((y) => y.year === row.year)?.count ?? 0);
        expect(rows.reduce((sum, r) => sum + r.count, 0)).toBe(report.records.length);
        // After the summary, before the open records (the order the configuration gives).
        expect(html.indexOf('data-part="summary"')).toBeLessThan(html.indexOf('data-part="timeline-years"'));
        expect(html.indexOf('data-part="timeline-years"')).toBeLessThan(html.indexOf('data-part="open-records"'));
      }),
      RUNS,
    );
  });

  it("is not drawn when the report has no records: the empty or incomplete state takes its place", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(lease, { records: "none" }), ({ city, report }) => {
        const html = render(yearsConfig, leaseEn, lease, city, report);
        expect(html).not.toContain('data-part="timeline-years"');
        expect(html).toContain('data-part="empty"');
      }),
      RUNS,
    );
  });
});

describe("timeline-history", () => {
  it("lists one dated item per date, newest first, with every result and grade as published and counts adding up to the records", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(
        reportArb(inspection, { records: "some" }).chain((c) => withResults(c.report.records).map((records) => ({ ...c, records }))),
        ({ city, report, records }) => {
          const html = render(historyConfig, historyEn, inspection, city, { ...report, records });
          const part = partOf(html, "timeline-history");
          expect(part).toBeDefined();
          const markup = part as string;
          expect(markup).toContain(`>${HISTORY}</h2>`);
          expect(markup).toContain("<ol");
          const dates = [...markup.matchAll(/data-history-item="([^"]+)"/g)].map((m) => m[1] as string);
          const distinct = [...new Set(records.map((r) => r.eventDate))].sort().reverse();
          expect(dates).toEqual(distinct);
          const counts = [...markup.matchAll(/>(\d+) records?</g)].map((m) => Number(m[1]));
          expect(counts.reduce((a, b) => a + b, 0)).toBe(records.length);
          for (const date of distinct) {
            const item = markup.slice(markup.indexOf(`data-history-item="${date}"`));
            const one = item.slice(0, item.indexOf("</li>"));
            const sameDay = records.filter((r) => r.eventDate === date);
            expect(one).toContain(`dateTime="${date}"`);
            for (const r of sameDay) if (r.result !== undefined) expect(one).toContain(`>${r.result.replaceAll("&", "&amp;")}</p>`);
            for (const r of sameDay) if (r.grade !== undefined) expect(one).toContain(`>${en["latest.grade"].replace("{grade}", () => r.grade as string)}</span>`);
            expect(one).toMatch(/href="https:\/\/records\.example\.org\//);
          }
        },
      ),
      RUNS,
    );
  });

  it("uses the reviewed titles of a date's records when the city published no result that day, and never an unreviewed one", () => {
    const city = inspection.find((c) => c.city.key === "nyc") as LiveCity;
    const datasetKey = "restaurant-inspections";
    const base = { city: "nyc", datasetKey, kind: "inspection" as const, placeId: "nyc:camis:1", status: "other" as const, severity: "low" as const, loadedAt: "2026-12-03T10:00:00.000Z" };
    const records: CivicRecord[] = [
      { ...base, id: "nyc:restaurant-inspections:1", eventDate: "2026-01-22", category: "10F", sourceUrl: "https://records.example.org/1" },
      { ...base, id: "nyc:restaurant-inspections:2", eventDate: "2026-01-22", category: "04L", sourceUrl: "https://records.example.org/2" },
      { ...base, id: "nyc:restaurant-inspections:3", eventDate: "2025-03-01", category: "10F", result: "Violations were cited in the following area(s).", grade: "A", sourceUrl: "https://records.example.org/3" },
    ];
    const glossary: GlossaryEntry[] = [
      { datasetKey, category: "10F", plain: { en: "The city recorded a surface that was not easy to clean.", es: "La ciudad registró una superficie difícil de limpiar." }, sourceText: "Non-food contact surface improperly constructed.", reviewedBy: "Test reviewer", reviewed: true },
      { datasetKey, category: "04L", plain: { en: "Unreviewed title", es: "Sin revisar" }, sourceText: "Evidence of mice.", reviewedBy: "", reviewed: false },
    ];
    const rows = reportView({ records, rejects: [], questions: [], datasets: [], stale: false, complete: true }, { city, glossary, messages: historyEn, locale: "en" }).rows;
    expect(historyItems(rows, "en")).toEqual([
      { id: "2026-01-22", eventDate: "2026-01-22", texts: ["The city recorded a surface that was not easy to clean."], recordCount: 2, sourceUrl: "https://records.example.org/1" },
      { id: "2025-03-01", eventDate: "2025-03-01", texts: ["Violations were cited in the following area(s)."], grades: ["A"], recordCount: 1, sourceUrl: "https://records.example.org/3" },
    ]);
  });

  it("is not drawn when the report has no records", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(inspection, { records: "none" }), ({ city, report }) => {
        expect(render(historyConfig, historyEn, inspection, city, report)).not.toContain('data-part="timeline-history"');
      }),
      RUNS,
    );
  });

  it("needs the app's heading: the wording check names parts.history.heading", () => {
    const { history: _history, ...others } = inspectionEn.parts ?? {};
    expect(() => checkAppWording(historyConfig, { ...inspectionEn, parts: others })).toThrow(/parts\.history\.heading \(for the "timeline-history" part\)/);
    expect(checkAppWording(historyConfig, historyEn)).toBe(historyEn);
  });
});
