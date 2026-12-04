/**
 * Property DS17 (task 12.3; requirements 12.3 and 12.5): for any records, the counts the summary cards show equal
 * `summarise`'s, and the severity rows' open and closed counts add up to the summary's open and closed totals.
 */
import { SEVERITIES, STATUSES, RECORD_KINDS, summarise, type CivicRecord } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AddressCard } from "../src/components/address-card";
import { PlainSentenceCard } from "../src/components/plain-sentence-card";
import { severityRows, showsBreakdown } from "../src/logic/severity-rows";
import { t } from "../src/messages/format";
import { FORMAT_LOCALE, LOCALES, type Locale, type MessageKey } from "../src/messages/keys";
import { UiProvider } from "../src/provider";

const RUNS = { numRuns: 250 };
/** Rendering hundreds of cards takes a few seconds when the whole suite runs in parallel. */
const TIMEOUT = 60_000;
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");
const PLACE = "testcity:place:1";
const LOADED = "2026-11-21T06:00:00Z";

const recordsArb = fc
  .array(
    fc.record({
      status: fc.constantFrom(...STATUSES),
      severity: fc.constantFrom(...SEVERITIES),
      kind: fc.constantFrom(...RECORD_KINDS),
      label: fc.option(fc.constantFrom("Class A", "Class B", "Type 1", "Level 3"), { nil: undefined }),
      year: fc.integer({ min: 2015, max: 2026 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 }),
    }),
    { maxLength: 60 },
  )
  .map((items) =>
    items.map((it, i): CivicRecord => {
      const r: CivicRecord = {
        id: `testcity:ds:${String(i).padStart(4, "0")}`,
        city: "testcity",
        datasetKey: "ds",
        kind: it.kind,
        placeId: PLACE,
        eventDate: `${it.year}-${String(it.month).padStart(2, "0")}-${String(it.day).padStart(2, "0")}`,
        status: it.status,
        severity: it.severity,
        sourceUrl: `https://data.example.org/r/${i}`,
        loadedAt: LOADED,
      };
      if (it.label !== undefined) r.sourceSeverityLabel = it.label;
      return r;
    }),
  );

function render(locale: Locale, node: React.ReactNode): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      {node}
    </UiProvider>,
  );
}

/** A catalogue text as the provider writes it, with the locale's number format. */
function text(locale: Locale, key: MessageKey, count: number): string {
  return t(locale, key, { count }, (n) => new Intl.NumberFormat(FORMAT_LOCALE[locale]).format(n));
}

/** The texts of the status pills in a piece of markup, in order. */
function pillsOf(html: string): string[] {
  return [...html.matchAll(/<span class="inline-flex shrink-0 items-center whitespace-nowrap rounded-pill font-body[^"]*">([^<]*)<\/span>/g)].map(
    (m) => m[1] as string,
  );
}

describe("DS17: summary counts", () => {
  it("severity rows equal summarise's counts by severity, exist exactly for levels with records, and add up to the totals", () => {
    fc.assert(
      fc.property(recordsArb, (records) => {
        const summary = summarise(PLACE, records, { dataLoadedAt: LOADED, stale: false });
        const rows = severityRows(records);
        expect(rows.map((r) => r.severity)).toEqual(SEVERITIES.filter((s) => records.some((r) => r.severity === s)));
        for (const row of rows) {
          expect({ open: row.open, closed: row.closed }).toEqual(summary.bySeverity[row.severity]);
          const at = records.filter((r) => r.severity === row.severity);
          expect(row.open + row.closed + row.other).toBe(at.length);
          const labels = [...new Set(at.flatMap((r) => (r.sourceSeverityLabel === undefined ? [] : [r.sourceSeverityLabel])))].sort();
          expect(row.cityLabels).toEqual(labels);
        }
        expect(rows.reduce((n, r) => n + r.open, 0)).toBe(summary.open);
        expect(rows.reduce((n, r) => n + r.closed, 0)).toBe(summary.closed);
        expect(rows.reduce((n, r) => n + r.open + r.closed + r.other, 0)).toBe(summary.total);
      }),
      RUNS,
    );
  }, TIMEOUT);

  it("the plain-sentence card's pills and breakdown show exactly the summary's and the rows' counts", () => {
    fc.assert(
      fc.property(recordsArb, fc.constantFrom(...LOCALES), (records, locale) => {
        const summary = summarise(PLACE, records, { dataLoadedAt: LOADED, stale: false });
        const rows = severityRows(records);
        const html = render(locale, <PlainSentenceCard sentence="S" supporting="T" summary={summary} severityRows={rows} />);
        const [head, ...rowParts] = html.split('data-severity-row="');
        const other = summary.total - summary.open - summary.closed;
        const expected = [text(locale, "count.open", summary.open), text(locale, "count.closed", summary.closed)];
        if (other > 0) expected.push(text(locale, "count.other", other));
        expect(pillsOf(head as string)).toEqual(expected);
        if (!showsBreakdown(rows)) {
          expect(rowParts).toHaveLength(0);
          return;
        }
        expect(rowParts).toHaveLength(rows.length);
        rows.forEach((row, i) => {
          const pills = [text(locale, "count.open", row.open), text(locale, "count.closed", row.closed)];
          if (row.other > 0) pills.push(text(locale, "count.other", row.other));
          expect(pillsOf(rowParts[i] as string)).toEqual(pills);
        });
        if (summary.mostRecent !== undefined) expect(html).toContain(`dateTime="${summary.mostRecent.eventDate}"`);
        else expect(html).not.toContain("dateTime=");
      }),
      RUNS,
    );
  }, TIMEOUT);

  it("the address card's outline states the summary's open count", () => {
    fc.assert(
      fc.property(recordsArb, fc.constantFrom(...LOCALES), (records, locale) => {
        const summary = summarise(PLACE, records, { dataLoadedAt: LOADED, stale: false });
        const place = { placeId: PLACE, city: "testcity", kind: "building" as const, address: "1 Example Way", normalisedAddress: "1 EXAMPLE WAY" };
        const html = render(locale, <AddressCard place={place} openCount={summary.open} freshness={{ loadedAt: LOADED, stale: false }} />);
        const label = /role="img" aria-label="([^"]*)"/.exec(html)?.[1] ?? "";
        if (summary.open === 0) expect(label).not.toMatch(/\d/);
        else expect(label).toContain(new Intl.NumberFormat(FORMAT_LOCALE[locale]).format(summary.open));
      }),
      RUNS,
    );
  }, TIMEOUT);
});
