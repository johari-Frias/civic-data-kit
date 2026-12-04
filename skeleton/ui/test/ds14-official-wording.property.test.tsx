/**
 * Property DS14 (task 14.2; requirements 14.2, 14.3, 14.4 and 16.3): for any record and glossary entry,
 * `officialWording` gives the description when there is one, else the source text of a reviewed entry, else none;
 * the text shown equals its source exactly; an unreviewed entry never changes the row or the title. The glossary
 * popover part of DS14 joins with task 14.5.
 */
import { RECORD_KINDS, SEVERITIES, STATUSES, type CivicRecord, type GlossaryEntry } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordRow } from "../src/components/record-row";
import { officialWording, recordTitle } from "../src/logic/official-wording";
import { t } from "../src/messages/format";
import { LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";
import type { RecordView } from "../src/types";

const RUNS = { numRuns: 250 };
const TIMEOUT = 60_000;
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

/** Official text as a city might publish it: any characters, including ones HTML escapes. */
const textArb = fc.string({ minLength: 1, maxLength: 80, unit: "grapheme" }).filter((s) => s.trim() !== "");

const recordArb = fc
  .record({
    kind: fc.constantFrom(...RECORD_KINDS),
    status: fc.constantFrom(...STATUSES),
    severity: fc.constantFrom(...SEVERITIES),
    category: fc.option(fc.constantFrom("C1", "C2", "C3"), { nil: undefined }),
    description: fc.option(textArb, { nil: undefined }),
  })
  .map(({ category, description, ...rest }): CivicRecord => {
    const r: CivicRecord = {
      id: "testcity:ds:0001",
      city: "testcity",
      datasetKey: "ds",
      placeId: "testcity:place:1",
      eventDate: "2026-10-21",
      sourceUrl: "https://data.example.org/r/1",
      loadedAt: "2026-11-21T06:00:00Z",
      ...rest,
    };
    if (category !== undefined) r.category = category;
    if (description !== undefined) r.description = description;
    return r;
  });

const entryArb = fc.record({
  datasetKey: fc.constantFrom("ds", "other"),
  category: fc.constantFrom("C1", "C2", "C3"),
  plain: fc.record({ en: textArb, es: textArb }),
  sourceText: textArb,
  reviewedBy: fc.constant("Tenant organiser"),
  reviewed: fc.boolean(),
}) satisfies fc.Arbitrary<GlossaryEntry>;

function view(record: CivicRecord, entry: GlossaryEntry | undefined): RecordView {
  return { record, datasetName: "Dataset", ...(entry !== undefined ? { glossaryEntry: entry } : {}) };
}

function render(locale: Locale, v: RecordView): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      <RecordRow {...v} />
    </UiProvider>,
  );
}

function decode(html: string): string {
  return html
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** The entry when it is reviewed and written for the record's dataset and category; otherwise undefined. */
function applied(record: CivicRecord, entry: GlossaryEntry | undefined): GlossaryEntry | undefined {
  return entry !== undefined && entry.reviewed && entry.datasetKey === record.datasetKey && entry.category === record.category ? entry : undefined;
}

describe("DS14: official wording", () => {
  it("gives the description, else a reviewed entry's source text, else none, unchanged", () => {
    fc.assert(
      fc.property(recordArb, fc.option(entryArb, { nil: undefined }), (record, entry) => {
        const w = officialWording(view(record, entry));
        if (record.description !== undefined) expect(w).toEqual({ kind: "description", text: record.description });
        else if (applied(record, entry) !== undefined) expect(w).toEqual({ kind: "standard", text: entry?.sourceText });
        else expect(w).toEqual({ kind: "none" });
      }),
      RUNS,
    );
  });

  it("shows the wording exactly as given, introduced by its catalogue label, or no wording line", () => {
    fc.assert(
      fc.property(recordArb, fc.option(entryArb, { nil: undefined }), fc.constantFrom(...LOCALES), (record, entry, locale) => {
        const v = view(record, entry);
        const html = render(locale, v);
        const w = officialWording(v);
        const line = /<p [^>]*data-wording="(\w+)">([^<]*)<span data-official="">([^<]*)<\/span><\/p>/.exec(html);
        if (w.kind === "none") {
          expect(html).not.toContain("data-wording");
          return;
        }
        expect(line?.[1]).toBe(w.kind);
        expect(decode(line?.[2] ?? "").trim()).toBe(t(locale, w.kind === "description" ? "record.cityWrote" : "record.standardWording"));
        expect(decode(line?.[3] ?? "")).toBe(w.text);
      }),
      RUNS,
    );
  });

  it("titles a row with the reviewed entry's plain text in the active language, otherwise the kind's name", () => {
    fc.assert(
      fc.property(recordArb, fc.option(entryArb, { nil: undefined }), fc.constantFrom(...LOCALES), (record, entry, locale) => {
        const v = view(record, entry);
        const title = recordTitle(v, locale);
        const entryShown = applied(record, entry);
        const want = entryShown !== undefined ? entryShown.plain[locale] : t(locale, `record.kind.${record.kind}`);
        expect(title).toEqual({ text: want, reviewed: entryShown !== undefined });
        const shown = /<p [^>]*data-title="">([^<]*)<\/p>/.exec(render(locale, v))?.[1];
        expect(decode(shown ?? "")).toBe(want);
      }),
      RUNS,
    );
  });

  it("an unreviewed entry, or an entry for another dataset or category, changes nothing in the row", () => {
    fc.assert(
      fc.property(recordArb, entryArb, fc.constantFrom(...LOCALES), (record, entry, locale) => {
        fc.pre(applied(record, entry) === undefined);
        expect(render(locale, view(record, entry))).toBe(render(locale, view(record, undefined)));
        // and never shows its texts unless the record's own description happens to equal them
        const html = decode(render(locale, view(record, entry)));
        if (record.description !== entry.sourceText) expect(html).not.toContain(`data-official="">${entry.sourceText}<`);
      }),
      RUNS,
    );
  }, TIMEOUT);

  it("every row links to its official record", () => {
    fc.assert(
      fc.property(recordArb, fc.option(entryArb, { nil: undefined }), (record, entry) => {
        expect(render("en", view(record, entry))).toContain(`href="${record.sourceUrl}"`);
      }),
      RUNS,
    );
  });
});
