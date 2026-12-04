/**
 * Property IF1: latest inspection (inspection-finder task 9.2, design.md "Correctness properties", requirement 7.1).
 *
 * For any records of a business, the latest inspection's date is the greatest `eventDate`, and its results and grades
 * are exactly the distinct `result` and `grade` values of the records with that date, in record order (by id),
 * unchanged. Checked on `inspectionsOf` and on the whole Inspection Finder report as rendered: the latest inspection
 * card shows that date, each of those results and one "Grade: {grade}" pill per grade, in that order, and links to the
 * official record (requirements 7.2 to 7.4).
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

/** Few dates, so several records share one. */
const dateArb = fc.constantFrom("2024-02-01", "2024-11-20", "2025-01-07", "2026-01-22", "2026-11-30");
/** Results and grades as cities publish them, near-duplicates that must stay apart, and any other text. */
const valueArb = fc.oneof(
  fc.constantFrom("Pass", "Fail", "Pass w/ Conditions", "pass", "Pass ", "Violations were cited in the following area(s).", "No violations were recorded at the time of this inspection.", "A", "B", "Z", "N", "Not Yet Graded", "<b>&\"'"),
  fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim() !== ""),
);

function recordsArb(city: string, datasetKey: string): fc.Arbitrary<CivicRecord[]> {
  return fc.uniqueArray(fc.stringMatching(/^[a-z0-9]{1,6}$/), { minLength: 1, maxLength: 14 }).chain((ids) =>
    fc.tuple(
      ...ids.map((id) =>
        fc
          .record({ eventDate: dateArb, result: valueArb, grade: valueArb, score: fc.integer({ min: 0, max: 99 }), loadedAt: instantArb }, { requiredKeys: ["eventDate", "loadedAt"] })
          .map((r): CivicRecord => ({ ...r, id, city, datasetKey, kind: "inspection", placeId: PLACE, status: "other", severity: "low", sourceUrl: `https://records.example.org/${encodeURIComponent(id)}` })),
      ),
    ),
  );
}

const caseArb = fc.constantFrom(...cities).chain((city) => {
  const mapping = city.mappings.find((m) => m.app === "inspection-finder");
  if (mapping === undefined) throw new Error(`the city ${city.city.key} has no Inspection Finder dataset`);
  return recordsArb(city.city.key, mapping.datasetKey).map((records) => ({ city, datasetKey: mapping.datasetKey, records }));
});

/** The expected latest inspection, worked out from its definition. */
function expectedLatest(records: readonly CivicRecord[]): { eventDate: string; results: string[]; grades: string[]; sourceUrl: string } {
  const eventDate = records.map((r) => r.eventDate).reduce((a, b) => (b > a ? b : a));
  const sameDay = records.filter((r) => r.eventDate === eventDate).sort((a, b) => (a.id < b.id ? -1 : 1));
  const firstOf = (key: "result" | "grade"): string[] => sameDay.flatMap((r, i) => (r[key] !== undefined && sameDay.findIndex((s) => s[key] === r[key]) === i ? [r[key]] : []));
  return { eventDate, results: firstOf("result"), grades: firstOf("grade"), sourceUrl: (sameDay[0] as CivicRecord).sourceUrl };
}

const unescape = (html: string): string => html.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
const texts = (html: string, attribute: string): string[] => [...html.matchAll(new RegExp(`<(?:p|span)[^>]*\\b${attribute}=""[^>]*>([^<]*)</(?:p|span)>`, "g"))].map((m) => unescape(m[1] as string));

describe("Property IF1: latest inspection", () => {
  it("inspectionsOf puts first the greatest date, with exactly that date's distinct results and grades in record order", () => {
    fc.assert(
      fc.property(caseArb, fc.boolean(), ({ records }, reversed) => {
        const input = reversed ? [...records].reverse() : records;
        const latest = inspectionsOf(input)[0];
        const expected = expectedLatest(records);
        expect(latest).toBeDefined();
        expect({ eventDate: latest?.eventDate, results: latest?.results, grades: latest?.grades, sourceUrl: latest?.sourceUrl }).toEqual(expected);
        // The same records in any order give the same inspection.
        expect(inspectionsOf([...input].reverse())[0]).toEqual(latest);
        expect(latest?.records.map((r) => r.id)).toEqual(records.filter((r) => r.eventDate === expected.eventDate).map((r) => r.id).sort((a, b) => (a < b ? -1 : 1)));
      }),
      RUNS,
    );
  });

  it("the report's latest inspection card shows that date, every result and every grade unchanged, and the official record", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(caseArb, ({ city, datasetKey, records }) => {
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
        expect(report.datasets.some((d) => d.datasetKey === datasetKey)).toBe(true);
        const view = reportView(report, { city, glossary: [], messages: inspectionEn, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en" now={() => new Date("2026-12-04T00:00:00Z")}>
            <ReportFrame config={inspectionConfig} messages={inspectionEn} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: PLACE }, view }} hash="" onRetry={() => undefined} />
          </UiProvider>,
        );
        const start = html.indexOf('data-part="latest-inspection"');
        expect(start).toBeGreaterThan(-1);
        const card = html.slice(start, html.indexOf("</section>", start));
        const expected = expectedLatest(records);
        expect(card).toContain(`dateTime="${expected.eventDate}"`);
        expect(card).toContain(`>${en["latest.heading"]}</h2>`);
        expect(card.includes(en["latest.resultLabel"])).toBe(expected.results.length > 0);
        expect(texts(card, "data-result")).toEqual(expected.results);
        expect(texts(card, "data-grade")).toEqual(expected.grades.map((grade) => en["latest.grade"].replace("{grade}", () => grade)));
        expect(card).toContain(`href="${expected.sourceUrl}"`);
        // The card comes before the plain sentence, after the address card (requirement 6.1).
        expect(html.indexOf('data-part="summary"')).toBeGreaterThan(start);
      }),
      RUNS,
    );
  });
});
