/**
 * Property KU4 (kit-ui task 7.8; requirements 8.1 to 8.3): for any report, the unfiltered full list has exactly one row
 * per record, newest first; every row links to its record's `sourceUrl`; the open list holds exactly the open records.
 * Also: a focus on some records (S11) shows exactly those of them that belong to the report.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { focusedRecordsHash, newestFirst, recordsFocus, reportView } from "../../src/screens/logic/report-view";
import { OpenRecordsPart } from "../../src/screens/report/open-records";
import { RecordsPart } from "../../src/screens/report/records";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const { cities } = citiesOf("lease-check");
const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

/** Each rendered row's record id and the official link inside it, in page order. */
function rowsOf(html: string): Array<{ id: string; hrefs: string[] }> {
  const parts = html.split(/<div[^>]*data-record="/).slice(1);
  return parts.map((part) => ({ id: part.slice(0, part.indexOf('"')), hrefs: [...part.matchAll(/href="([^"]*)"/g)].map((m) => m[1] as string) }));
}

function render(node: React.ReactNode): string {
  return renderToStaticMarkup(<UiProvider locale="en">{node}</UiProvider>);
}

describe("KU4: every record, every link", () => {
  it("the full list shows each record once, newest first, each linking to its official record", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages: leaseEn, locale: "en" });
        const rows = rowsOf(render(<RecordsPart view={view} messages={leaseEn} />));
        const expected = [...report.records].sort(newestFirst);
        expect(rows.map((r) => r.id)).toEqual(expected.map((r) => escaped(r.id)));
        for (let i = 1; i < expected.length; i += 1) expect((expected[i - 1] as (typeof expected)[number]).eventDate >= (expected[i] as (typeof expected)[number]).eventDate).toBe(true);
        rows.forEach((row, i) => expect(row.hrefs).toContain(escaped((expected[i] as (typeof expected)[number]).sourceUrl)));
      }),
      RUNS,
    );
  });

  it("the open list holds exactly the open records, and links to the full list with the count of every record", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages: leaseEn, locale: "en" });
        const html = render(<OpenRecordsPart view={view} messages={leaseEn} allHref="#all-records" />);
        const open = [...report.records].filter((r) => r.status === "open").sort(newestFirst);
        expect(rowsOf(html).map((r) => r.id)).toEqual(open.map((r) => escaped(r.id)));
        expect(html).toContain('href="#all-records"');
        const n = report.records.length;
        expect(html).toContain(escaped(n === 1 ? `See the ${n} report` : `See all ${new Intl.NumberFormat("en-US").format(n)} reports`));
        expect(html.includes(escaped(leaseEn.report.noneOpen as string))).toBe(open.length === 0);
        expect(html).not.toContain(escaped(en["empty.none"]));
      }),
      RUNS,
    );
  });

  it("a focus shows exactly the focused records of the report, and a way back to all of them", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(
        reportArb(cities).chain((c) => fc.tuple(fc.constant(c), fc.subarray(c.report.records.map((r) => r.id)), fc.array(fc.stringMatching(/^zz[a-z]{1,4}$/), { maxLength: 3 }))),
        ([{ city, report }, chosen, strangers]) => {
          const view = reportView(report, { city, glossary: [], messages: leaseEn, locale: "en" });
          const focus = recordsFocus(focusedRecordsHash([...chosen, ...strangers]));
          const html = render(<RecordsPart view={view} messages={leaseEn} {...(focus.ids === undefined ? {} : { focusIds: focus.ids })} />);
          const ids = rowsOf(html).map((r) => r.id);
          if (chosen.length === 0) {
            expect(ids).toHaveLength(report.records.length);
            expect(html).not.toContain(escaped(en["screen.focused.showAll"]));
          } else {
            const expected = [...report.records].filter((r) => chosen.includes(r.id)).sort(newestFirst);
            expect(ids).toEqual(expected.map((r) => escaped(r.id)));
            expect(html).toContain(escaped(en["screen.focused.showAll"]));
          }
        },
      ),
      RUNS,
    );
  });
});
