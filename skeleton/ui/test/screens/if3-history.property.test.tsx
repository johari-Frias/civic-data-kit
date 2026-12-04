/**
 * Property IF3: inspection history (inspection-finder task 11.2, design.md "Correctness properties", requirement 9.1).
 *
 * For any records, there is one item per distinct `eventDate`, newest first; the items' record counts add up to the
 * number of records; every record belongs to exactly one item. Checked on `inspectionsOf` and on the whole Inspection
 * Finder report as rendered, for every city of the app: the "Inspection history" card lists one dated item per date,
 * newest first, each with "{count} records" for that date, every result and grade the city published that day,
 * unchanged, and the official record (requirements 9.1 and 9.2).
 */
import type { PlaceReport } from "@civic-data-kit/adapters";
import { summarise, type CivicRecord } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { reportView } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { inspectionsOf } from "../../src/screens/report/inspections";
import { citiesOf, instantArb, RUNS } from "./report-arbitraries";

const { cities } = citiesOf("inspection-finder");
const PLACE = "test:business:1";
const HEADING = inspectionEn.parts?.history?.heading as string;

/** Few dates, so several records share one. */
const dateArb = fc.constantFrom("2023-05-04", "2024-02-01", "2024-11-20", "2026-01-22", "2026-11-30");
/** Results and grades as cities publish them, near-duplicates that must stay apart, and any other text. */
const valueArb = fc.oneof(
  fc.constantFrom("Pass", "Fail", "pass", "Pass w/ Conditions", "Violations were cited in the following area(s).", "A", "B", "N", " Under 70 (Red)", "70-89 (Yellow)", "<b>&\"'"),
  fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim() !== ""),
);

const caseArb = fc.constantFrom(...cities).chain((city) => {
  const mapping = city.mappings.find((m) => m.app === "inspection-finder");
  if (mapping === undefined) throw new Error(`the city ${city.city.key} has no Inspection Finder dataset`);
  return fc.uniqueArray(fc.stringMatching(/^[a-z0-9]{1,6}$/), { minLength: 1, maxLength: 16 }).chain((ids) =>
    fc
      .tuple(
        ...ids.map((id) =>
          fc
            .record({ eventDate: dateArb, result: valueArb, grade: valueArb, loadedAt: instantArb }, { requiredKeys: ["eventDate", "loadedAt"] })
            .map((r): CivicRecord => ({ ...r, id, city: city.city.key, datasetKey: mapping.datasetKey, kind: "inspection", placeId: PLACE, status: "other", severity: "unknown", sourceUrl: `https://records.example.org/${encodeURIComponent(id)}` })),
        ),
      )
      .map((records) => ({ city, records })),
  );
});

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

describe("Property IF3: inspection history", () => {
  it("inspectionsOf gives one item per distinct date, newest first, and every record in exactly one item", () => {
    fc.assert(
      fc.property(caseArb, fc.boolean(), ({ records }, reversed) => {
        const items = inspectionsOf(reversed ? [...records].reverse() : records);
        const dates = [...new Set(records.map((r) => r.eventDate))].sort().reverse();
        expect(items.map((i) => i.eventDate)).toEqual(dates);
        expect(items.reduce((sum, i) => sum + i.records.length, 0)).toBe(records.length);
        for (const record of records) {
          const holding = items.filter((i) => i.records.includes(record));
          expect(holding).toHaveLength(1);
          expect(holding[0]?.eventDate).toBe(record.eventDate);
        }
      }),
      RUNS,
    );
  });

  it("the report's inspection history shows one dated item per date, newest first, with its count, results, grades and official record", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(caseArb, ({ city, records }) => {
        const report: PlaceReport = {
          records,
          rejects: [],
          questions: [],
          datasets: city.mappings.map((m) => ({ datasetKey: m.datasetKey, read: "live" as const, covered: true, loadedAt: "2026-12-03T10:00:00.000Z", stale: false, problems: [] })),
          stale: false,
          complete: true,
          summary: summarise(PLACE, records, { dataLoadedAt: "2026-12-03T10:00:00.000Z", stale: false }),
          place: { placeId: PLACE, city: city.city.key, kind: "business", address: "100 Test Street", normalisedAddress: "100 TEST ST", tradeName: "Test Kitchen" },
        };
        const view = reportView(report, { city, glossary: [], messages: inspectionEn, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
            <ReportFrame config={inspectionConfig} messages={inspectionEn} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: PLACE }, view }} hash="" onRetry={() => undefined} />
          </UiProvider>,
        );
        const start = html.indexOf('data-part="timeline-history"');
        expect(start).toBeGreaterThan(-1);
        const card = html.slice(start, html.indexOf("</section>", start));
        expect(card).toContain(`>${escaped(HEADING)}</h2>`);
        expect(card).toContain("<ol");
        const expected = inspectionsOf(records);
        const dates = [...card.matchAll(/data-history-item="([^"]+)"/g)].map((m) => m[1] as string);
        expect(dates).toEqual(expected.map((i) => i.eventDate));
        const items = card.split("data-history-item=").slice(1);
        expect(items).toHaveLength(expected.length);
        items.forEach((item, n) => {
          const inspection = expected[n] as (typeof expected)[number];
          const one = item.slice(0, item.indexOf("</li>"));
          expect(one).toContain(`dateTime="${inspection.eventDate}"`);
          const texts = [...one.matchAll(/<p class="text-body[^"]*">([^<]*)<\/p>/g)].map((m) => m[1]);
          expect(texts).toEqual(inspection.results.map(escaped));
          const pills = [...one.matchAll(/<span class="[^"]*rounded-pill[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]);
          expect(pills).toEqual(inspection.grades.map((g) => escaped(en["latest.grade"].replace("{grade}", () => g))));
          const count = inspection.records.length;
          expect(one).toContain(`>${count} ${count === 1 ? "record" : "records"}</span>`);
          expect(one).toContain(`href="${escaped(inspection.sourceUrl)}"`);
        });
        const counts = [...card.matchAll(/>(\d+) records?<\/span>/g)].map((m) => Number(m[1]));
        expect(counts.reduce((a, b) => a + b, 0)).toBe(records.length);
        // After the serious violations, before the full list (requirement 6.1).
        expect(html.indexOf('data-part="serious"')).toBeLessThan(start);
        expect(html.indexOf('data-part="records"')).toBeGreaterThan(start);
      }),
      RUNS,
    );
  });
});
