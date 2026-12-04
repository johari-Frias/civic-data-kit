/**
 * Property DS9 (task 14.4; requirement 14.5): for any records and filter value, `filterRecords` returns exactly the
 * records that match every chosen value, in input order; `filterOptions` offers exactly the values present; each
 * choice's count equals the length of the result it would give. The rendered filters show the same counts, and a
 * chosen value stays visible even when the records do not have it.
 */
import { RECORD_KINDS, SEVERITIES, STATUSES, type CivicRecord } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordFilters } from "../src/components/record-filters";
import { filterOptions, filterRecords, optionCount, type FilterValue } from "../src/logic/filters";
import { FORMAT_LOCALE, LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";

const RUNS = { numRuns: 250 };
const TIMEOUT = 60_000;
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

const recordsArb = fc
  .array(
    fc.record({ status: fc.constantFrom(...STATUSES), kind: fc.constantFrom(...RECORD_KINDS), severity: fc.constantFrom(...SEVERITIES) }),
    { maxLength: 40 },
  )
  .map((items) =>
    items.map(
      (it, i): CivicRecord => ({
        id: `testcity:ds:${String(i).padStart(4, "0")}`,
        city: "testcity",
        datasetKey: "ds",
        placeId: "testcity:place:1",
        eventDate: "2026-10-21",
        sourceUrl: `https://data.example.org/r/${i}`,
        loadedAt: "2026-11-21T06:00:00Z",
        ...it,
      }),
    ),
  );

const valueArb: fc.Arbitrary<FilterValue> = fc.record({
  status: fc.constantFrom("all" as const, ...STATUSES),
  kind: fc.constantFrom("all" as const, ...RECORD_KINDS),
  severity: fc.constantFrom("all" as const, ...SEVERITIES),
});

const FIELDS = ["status", "kind", "severity"] as const;
const ALL_VALUES = { status: STATUSES, kind: RECORD_KINDS, severity: SEVERITIES } as const;

function render(locale: Locale, records: readonly CivicRecord[], value: FilterValue): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      <RecordFilters records={records} value={value} onChange={() => undefined} />
    </UiProvider>,
  );
}

describe("DS9: filters", () => {
  it("filterRecords keeps exactly the records that match every chosen value, in input order", () => {
    fc.assert(
      fc.property(recordsArb, valueArb, (records, value) => {
        const kept = filterRecords(records, value);
        const want = records.filter((r) => FIELDS.every((f) => value[f] === "all" || r[f] === value[f]));
        expect(kept).toEqual(want);
        // in input order: the kept records' positions rise
        const positions = kept.map((r) => records.indexOf(r));
        expect(positions).toEqual([...positions].sort((a, b) => a - b));
      }),
      RUNS,
    );
  });

  it("filterOptions offers exactly the values present, in the model's order", () => {
    fc.assert(
      fc.property(recordsArb, (records) => {
        const options = filterOptions(records);
        for (const f of FIELDS) {
          expect(options[f]).toEqual((ALL_VALUES[f] as readonly string[]).filter((v) => records.some((r) => r[f] === v)));
        }
      }),
      RUNS,
    );
  });

  it("each choice's count equals the length of the result it would give", () => {
    fc.assert(
      fc.property(recordsArb, valueArb, (records, value) => {
        for (const f of FIELDS) {
          for (const choice of ["all", ...ALL_VALUES[f]]) {
            const change = { [f]: choice } as Partial<FilterValue>;
            expect(optionCount(records, value, change)).toBe(filterRecords(records, { ...value, ...change }).length);
          }
        }
      }),
      RUNS,
    );
  });

  it("the rendered filters show a group only for fields with more than one value, each chip with its count, and the shown total", () => {
    fc.assert(
      fc.property(recordsArb, valueArb, fc.constantFrom(...LOCALES), (records, value, locale) => {
        const html = render(locale, records, value);
        const options = filterOptions(records);
        const number = (n: number): string => new Intl.NumberFormat(FORMAT_LOCALE[locale]).format(n);
        const groups = [...html.matchAll(/data-filter="(\w+)"/g)].map((m) => m[1]);
        expect(groups).toEqual(FIELDS.filter((f) => options[f].length > 1 || value[f] !== "all"));
        for (const f of groups as Array<(typeof FIELDS)[number]>) {
          const part = html.split(`data-filter="${f}"`)[1]?.split("data-filter=")[0] ?? "";
          const counts = [...part.matchAll(/<span>[^<]*\(([\d,.]+)\)<\/span>/g)].map((m) => m[1]);
          const chosen = value[f];
          const offered: string[] = chosen === "all" || (options[f] as string[]).includes(chosen) ? options[f] : [...options[f], chosen];
          const want = ["all", ...offered].map((choice) => number(optionCount(records, value, { [f]: choice } as Partial<FilterValue>)));
          expect(counts).toEqual(want);
        }
        expect(html).toContain(`role="status"`);
        const status = /role="status"[^>]*>([^<]*)</.exec(html)?.[1] ?? "";
        expect(status).toContain(number(filterRecords(records, value).length));
        expect(status).toContain(number(records.length));
      }),
      RUNS,
    );
  }, TIMEOUT);
});
