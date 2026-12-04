/**
 * Property LC1: questions (lease-check task 12.2, design.md "Correctness properties", requirements 9.1, 9.2, 9.3 and
 * 9.5).
 *
 * For any building and records, the questions shown are exactly core's `questionsFor`, in its order, each worded with
 * Lease Check's text for its rule (the plural form `Intl.PluralRules` chooses for `count`, every placeholder filled, the
 * count in the locale's number format, the year and the category as they are), and each links to exactly its
 * `recordIds`: the link decodes to those IDs, and opening it shows those records and no others. With no questions the
 * report has no questions card. The same records in any order give the same card. The rules themselves are core's and
 * are tested there (kit-core P11); here they are only called.
 */
import { questionsFor, RECORD_KINDS, SEVERITIES, STATUSES, summarise, type CivicRecord, type Place, type Question } from "@civic-data-kit/core";
import type { LiveCity, PlaceReport } from "@civic-data-kit/adapters";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { FORMAT_LOCALE } from "../../src/messages/keys";
import { UiProvider } from "../../src/provider";
import { type Text } from "../../src/screens/app-messages";
import { focusedRecordsHash, newestFirst, recordsFocus, reportView, SOURCES_ID } from "../../src/screens/logic/report-view";
import { ReportFrame } from "../../src/screens/report";
import { questionViews } from "../../src/screens/report/questions";
import { citiesOf, RUNS } from "./report-arbitraries";

const { cities } = citiesOf("lease-check");
const NOW = new Date("2026-12-04T15:00:00Z");
const DAY = 86_400_000;
const WORDING = leaseEn.parts?.questions as Record<string, Text>;
const HEADING = WORDING.heading as string;

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const unescaped = (html: string): string => html.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

interface Case {
  city: LiveCity;
  place: Place;
  records: CivicRecord[];
}

/** City categories from a small set, so the repeated-category rule matches often; sometimes none. */
const categoryArb = fc.option(fc.constantFrom("Heat", "Leak", "Paint", "Door lock", "Pests & mice", "Plumbing"), { nil: undefined, freq: 5 });
/** Up to about four years before today, and a few days after it (a date after today matches no age rule). */
const dateArb = fc.integer({ min: -3, max: 1500 }).map((days) => new Date(NOW.getTime() - days * DAY).toISOString().slice(0, 10));

const caseArb: fc.Arbitrary<Case> = fc.constantFrom(...cities).chain((city) => {
  const keys = city.mappings.map((m) => m.datasetKey);
  const placeId = `${city.city.key}:test-building:1`;
  const place: Place = { placeId, city: city.city.key, kind: "building", address: "100 Test Street", normalisedAddress: "100 TEST ST" };
  const recordArb = fc
    .record(
      {
        sourceId: fc.string({ unit: "grapheme", minLength: 1, maxLength: 12 }),
        datasetKey: fc.constantFrom(...keys),
        kind: fc.constantFrom(...RECORD_KINDS),
        eventDate: dateArb,
        status: fc.constantFrom(...STATUSES),
        severity: fc.constantFrom(...SEVERITIES),
        category: categoryArb,
        loadedAt: fc.constant("2026-12-04T10:00:00.000Z"),
      },
      { requiredKeys: ["sourceId", "datasetKey", "kind", "eventDate", "status", "severity", "loadedAt"] },
    )
    .map(({ sourceId, category, ...r }): CivicRecord => {
      const id = `${city.city.key}:${r.datasetKey}:${sourceId}`;
      const record: CivicRecord = { ...r, id, city: city.city.key, placeId, sourceUrl: `https://records.example.org/${encodeURIComponent(id)}` };
      if (category !== undefined) record.category = category;
      return record;
    });
  return fc.uniqueArray(recordArb, { maxLength: 30, selector: (r) => r.id }).map((records) => ({ city, place, records }));
});

function questionsOf(c: Case, records: readonly CivicRecord[] = c.records): Question[] {
  return questionsFor(c.place, records, { timezone: c.city.city.timezone, now: NOW });
}

function reportOf(c: Case, records: readonly CivicRecord[] = c.records): PlaceReport {
  const datasets = c.city.mappings.map((m) => ({ datasetKey: m.datasetKey, read: "live" as const, covered: true, loadedAt: "2026-12-04T10:00:00.000Z", stale: false, problems: [] }));
  const report: PlaceReport = { records: [...records], rejects: [], questions: questionsOf(c, records), datasets, stale: false, complete: true, place: c.place };
  report.summary = summarise(c.place.placeId, [...records], { dataLoadedAt: "2026-12-04T10:00:00.000Z", stale: false });
  return report;
}

function render(c: Case, hash = "", records: readonly CivicRecord[] = c.records): string {
  const view = reportView(reportOf(c, records), { city: c.city, glossary: [], messages: leaseEn, locale: "en" });
  return renderToStaticMarkup(
    <UiProvider locale="en" now={() => NOW}>
      <ReportFrame config={leaseConfig} messages={leaseEn} cities={cities} phase={{ kind: "ready", target: { city: c.city.city.key, placeId: c.place.placeId }, view }} hash={hash} onRetry={() => undefined} />
    </UiProvider>,
  );
}

/** A part's markup, from its `data-part` to the next part's. */
function partOf(html: string, name: string): string | undefined {
  const start = html.indexOf(`data-part="${name}"`);
  if (start < 0) return undefined;
  const next = html.indexOf("data-part=", start + 1);
  return html.slice(start, next < 0 ? undefined : next);
}

/** The wording LC1 expects, worked out here without the part's code: the plural form, then each placeholder. */
function expectedText(question: Question): string {
  const text = WORDING[question.ruleId] as Text;
  const count = question.params.count as number;
  const form = typeof text === "string" ? text : (text[new Intl.PluralRules(FORMAT_LOCALE.en).select(count)] ?? text.other);
  return form.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, name: string) => (name === "count" ? new Intl.NumberFormat(FORMAT_LOCALE.en).format(count) : String(question.params[name])));
}

describe("Property LC1: questions", () => {
  it("words each of questionsFor's questions for its rule, in its order, with no placeholder left, and links it to exactly its records", () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const questions = questionsOf(c);
        const views = questionViews(questions, leaseEn, "en");
        expect(views).toHaveLength(questions.length);
        views.forEach((view, i) => {
          const question = questions[i] as Question;
          expect(view.text).toBe(expectedText(question));
          expect(view.text).not.toMatch(/\{[a-zA-Z][a-zA-Z0-9]*\}/);
          expect(view.href).toBe(focusedRecordsHash(question.recordIds));
          expect(recordsFocus(view.href).ids).toEqual(question.recordIds);
        });
      }),
      RUNS,
    );
  });

  it("the report shows exactly those questions under the heading, numbered in order, after the records and before the sources; none, no card", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const html = render(c);
        const part = partOf(html, "questions");
        const questions = questionsOf(c);
        if (questions.length === 0) {
          expect(part).toBeUndefined();
          expect(html).not.toContain(`>${escaped(HEADING)}</h2>`);
          return;
        }
        const markup = part as string;
        expect(markup).toContain(`>${escaped(HEADING)}</h2>`);
        const items = [...markup.matchAll(/<li[^>]*data-question="(\d+)"[\s\S]*?<\/li>/g)];
        expect(items.map((m) => Number(m[1]))).toEqual(questions.map((_, i) => i + 1));
        const links = items.map((m) => {
          const link = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(m[0]);
          return link === null ? undefined : { href: unescaped(link[1] as string), text: unescaped(link[2] as string) };
        });
        expect(links).toEqual(questions.map((q) => ({ href: focusedRecordsHash(q.recordIds), text: expectedText(q) })));
        // Requirement 5.1: after the open records and before the sources.
        const at = (name: string): number => html.indexOf(`data-part="${name}"`);
        expect(at("open-records")).toBeLessThan(at("questions"));
        expect(at("questions")).toBeLessThan(html.indexOf(`id="${SOURCES_ID}"`));
      }),
      RUNS,
    );
  });

  it("opening a question's link shows exactly its records, newest first", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(caseArb.filter((c) => questionsOf(c).length > 0), fc.nat(), (c, pick) => {
        const questions = questionsOf(c);
        const question = questions[pick % questions.length] as Question;
        const records = partOf(render(c, focusedRecordsHash(question.recordIds)), "records") as string;
        const shown = [...records.matchAll(/data-record="([^"]*)"/g)].map((m) => unescaped(m[1] as string));
        const wanted = new Set(question.recordIds);
        expect(shown).toEqual(c.records.filter((r) => wanted.has(r.id)).sort(newestFirst).map((r) => r.id));
      }),
      RUNS,
    );
  });

  it("the same records in any order give the same questions card", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(caseArb, fc.boolean(), (c, reversed) => {
        const shuffled = reversed ? [...c.records].reverse() : [...c.records].sort((a, b) => (a.eventDate < b.eventDate ? -1 : a.eventDate > b.eventDate ? 1 : 0));
        expect(partOf(render(c, "", shuffled), "questions")).toEqual(partOf(render(c), "questions"));
      }),
      RUNS,
    );
  });

  it("a business gets no questions card, whatever its records", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const business: Case = { ...c, place: { ...c.place, kind: "business", tradeName: "Test Kitchen" } };
        expect(questionsOf(business)).toEqual([]);
        expect(partOf(render(business), "questions")).toBeUndefined();
      }),
      RUNS,
    );
  });
});
