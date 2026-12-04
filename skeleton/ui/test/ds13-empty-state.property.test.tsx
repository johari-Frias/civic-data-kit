/**
 * Property DS13 (task 16.2; requirements 21.1 and 21.2): for any coverage, the empty state shows the no-records
 * sentence exactly when `complete` is true, and otherwise names every dataset that was not covered and never shows
 * the sentence. Rendered to static markup in Node.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "../src/components/empty-state";
import { t } from "../src/messages/format";
import { LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";
import type { Coverage, Freshness } from "../src/types";
const RUNS = { numRuns: 300 };
const NOW = new Date("2026-11-23T12:00:00Z");
const fixedNow = (): Date => NOW;
/** The text a reader sees: the markup without its tags, with entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
function render(locale: Locale, coverage: Coverage, withRetry: boolean): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      <EmptyState coverage={coverage} onRetry={withRetry ? () => undefined : undefined} />
    </UiProvider>,
  );
}
// Dataset names: letters, digits, spaces and a few signs, but no full stop or comma, so a name can never hold the
// sentence (which has both) or put it together with the text around it.
const nameArb = fc.stringMatching(/^[A-Za-zÀ-ÿ0-9 '&<>()-]{1,40}$/);
const loadedAtArb = fc
  .integer({ min: Date.parse("2000-01-01T00:00:00Z"), max: Date.parse("2030-12-31T23:59:59Z") })
  .map((ms) => new Date(ms).toISOString());
const freshnessArb: fc.Arbitrary<Freshness> = fc.record(
  { loadedAt: loadedAtArb, stale: fc.boolean(), snapshotTakenAt: loadedAtArb },
  { requiredKeys: ["loadedAt", "stale"] },
);
const completeArb: fc.Arbitrary<Coverage> = fc.record({
  complete: fc.constant(true as const),
  datasets: fc.array(fc.record({ name: nameArb, freshness: freshnessArb }), { maxLength: 6 }),
});
const incompleteArb: fc.Arbitrary<Extract<Coverage, { complete: false }>> = fc.record({
  complete: fc.constant(false as const),
  datasets: fc.array(
    fc.record({ name: nameArb, covered: fc.boolean(), freshness: freshnessArb }, { requiredKeys: ["name", "covered"] }),
    { maxLength: 6 },
  ),
});
const coverageArb = fc.oneof(completeArb, incompleteArb);
const localeArb = fc.constantFrom(...LOCALES);
describe("DS13: the empty state is honest about what was read", () => {
  it("shows the no-records sentence exactly when the coverage is complete", () => {
    fc.assert(
      fc.property(localeArb, coverageArb, fc.boolean(), (locale, coverage, withRetry) => {
        const text = textOf(render(locale, coverage, withRetry));
        expect(text.includes(t(locale, "empty.none"))).toBe(coverage.complete);
        // neither language's sentence, so a Spanish page never falls back to the English one either
        for (const other of LOCALES) if (!coverage.complete) expect(text).not.toContain(t(other, "empty.none"));
      }),
      RUNS,
    );
  });
  it("when incomplete, names every dataset that was not read, and says the report is not complete", () => {
    fc.assert(
      fc.property(localeArb, incompleteArb, fc.boolean(), (locale, coverage, withRetry) => {
        const text = textOf(render(locale, coverage, withRetry));
        expect(text).toContain(t(locale, "empty.incomplete.title"));
        expect(text).toContain(t(locale, "empty.incomplete.body"));
        for (const d of coverage.datasets) {
          if (!d.covered) expect(text).toContain(t(locale, "empty.datasetFailed", { dataset: d.name }));
        }
      }),
      RUNS,
    );
  });
  it("when complete, lists every dataset searched with when it was loaded", () => {
    fc.assert(
      fc.property(localeArb, completeArb, (locale, coverage) => {
        const html = render(locale, coverage, false);
        const items = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => textOf(m[1] as string));
        expect(items).toHaveLength(coverage.datasets.length);
        coverage.datasets.forEach((d, i) => {
          expect(items[i]).toContain(d.name);
        });
      }),
      RUNS,
    );
  });
  it("offers to try again only for an incomplete report, and only when the app gives a way to", () => {
    fc.assert(
      fc.property(localeArb, coverageArb, fc.boolean(), (locale, coverage, withRetry) => {
        const text = textOf(render(locale, coverage, withRetry));
        expect(text.includes(t(locale, "empty.retry"))).toBe(!coverage.complete && withRetry);
      }),
      RUNS,
    );
  });
});
