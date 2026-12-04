/**
 * Property DS8 (task 13.2; requirements 13.1 and 13.2): for any `byYear`, the chart has one column per year from the
 * earliest to the latest, ascending, with count labels equal to the data and 0 for missing years; bar heights equal
 * round(60 x count / max); the screen-reader table lists the same years and counts.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { YearChart } from "../src/components/year-chart";
import { BAR_MAX_HEIGHT, yearColumns } from "../src/logic/year-chart";
import { FORMAT_LOCALE, LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";

const RUNS = { numRuns: 250 };
/** Rendering hundreds of cards takes a few seconds when the whole suite runs in parallel. */
const TIMEOUT = 60_000;
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

const byYearArb = fc.uniqueArray(fc.record({ year: fc.integer({ min: 1990, max: 2030 }), count: fc.integer({ min: 0, max: 5_000 }) }), {
  selector: (e) => e.year,
  maxLength: 41,
});

function render(locale: Locale, byYear: ReadonlyArray<{ year: number; count: number }>): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      <YearChart title="Chart" byYear={byYear} />
    </UiProvider>,
  );
}

/** What the data says each year from the earliest to the latest should show. */
function expected(byYear: ReadonlyArray<{ year: number; count: number }>): Array<{ year: number; count: number; height: number }> {
  if (byYear.length === 0) return [];
  const first = Math.min(...byYear.map((e) => e.year));
  const last = Math.max(...byYear.map((e) => e.year));
  const max = Math.max(...byYear.map((e) => e.count));
  const out = [];
  for (let year = first; year <= last; year += 1) {
    const count = byYear.find((e) => e.year === year)?.count ?? 0;
    out.push({ year, count, height: max === 0 ? 0 : Math.round((BAR_MAX_HEIGHT * count) / max) });
  }
  return out;
}

describe("DS8: the year chart", () => {
  it("yearColumns gives one column per year, ascending, with the data's counts, 0 for missing years, and proportional heights", () => {
    fc.assert(
      fc.property(byYearArb, (byYear) => {
        const columns = yearColumns(byYear);
        expect(columns).toEqual(expected(byYear));
        if (columns.length > 0 && columns.some((c) => c.count > 0)) expect(Math.max(...columns.map((c) => c.height))).toBe(BAR_MAX_HEIGHT);
      }),
      RUNS,
    );
  }, TIMEOUT);

  it("the chart draws the same columns, count labels and bars, and the table lists the same years and counts", () => {
    fc.assert(
      fc.property(byYearArb, fc.constantFrom(...LOCALES), (byYear, locale) => {
        const html = render(locale, byYear);
        const want = expected(byYear);
        if (want.length === 0) {
          expect(html).toBe("");
          return;
        }
        const number = (n: number): string => new Intl.NumberFormat(FORMAT_LOCALE[locale]).format(n);
        const columns = [...html.matchAll(/data-column="(\d+)"><span[^>]*data-count="">([^<]*)<\/span><div ([^>]*)><\/div>/g)].map((m) => {
          const bar = /data-bar="(\d+)"/.exec(m[3] as string);
          return { year: Number(m[1]), count: m[2], height: bar === null ? 0 : Number(bar[1]), baseline: (m[3] as string).includes("data-baseline") };
        });
        expect(columns.map((c) => c.year)).toEqual(want.map((w) => w.year));
        expect(columns.map((c) => c.count)).toEqual(want.map((w) => number(w.count)));
        expect(columns.map((c) => c.height)).toEqual(want.map((w) => w.height));
        for (const c of columns) expect(c.baseline).toBe(c.height === 0);
        for (const w of want) if (w.height > 0) expect(html).toContain(`style="height:${w.height}px"`);
        // the year labels under the bars
        expect([...html.matchAll(/data-year="">(\d+)</g)].map((m) => Number(m[1]))).toEqual(want.map((w) => w.year));
        // the bars and labels are hidden; the table carries the same values
        expect(html).toMatch(/<div aria-hidden="true"[^>]*><div class="grid h-\[84px\]/);
        const table = /<table class="sr-only">(.*)<\/table>/.exec(html)?.[1] ?? "";
        expect(table).toContain("<caption>Chart</caption>");
        const rows = [...table.matchAll(/<tr><th scope="row">(\d+)<\/th><td>([^<]*)<\/td><\/tr>/g)].map((m) => ({ year: Number(m[1]), count: m[2] }));
        expect(rows).toEqual(want.map((w) => ({ year: w.year, count: number(w.count) })));
      }),
      RUNS,
    );
  }, TIMEOUT);

  it("reads bad counts as safe values and never throws", () => {
    fc.assert(
      fc.property(fc.array(fc.record({ year: fc.integer({ min: 2000, max: 2010 }), count: fc.double() }), { maxLength: 12 }), (byYear) => {
        const columns = yearColumns(byYear);
        for (const c of columns) {
          expect(Number.isInteger(c.count) && c.count >= 0).toBe(true);
          expect(c.height).toBeGreaterThanOrEqual(0);
          expect(c.height).toBeLessThanOrEqual(BAR_MAX_HEIGHT);
        }
        expect(() => render("en", byYear)).not.toThrow();
      }),
      RUNS,
    );
  }, TIMEOUT);
});
