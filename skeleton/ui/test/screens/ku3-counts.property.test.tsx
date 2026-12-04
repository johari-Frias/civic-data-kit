/**
 * Property KU3 (kit-ui task 7.2; requirements 7.2 to 7.5): for any report, the open, closed and other counts and the
 * most recent date shown equal the summary; the severity rows' counts add up to the open and closed totals; the plain
 * sentence's number equals the open count (Lease Check, which has the open list) or the total (Inspection Finder).
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { formatCalendarDate, formatMonthYear } from "../../src/format/dates";
import { t } from "../../src/messages/format";
import { UiProvider } from "../../src/provider";
import { fillText } from "../../src/screens/app-messages";
import { plainSentences, reportView, sentenceMode } from "../../src/screens/logic/report-view";
import { SummaryPart } from "../../src/screens/report/summary";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const num = (n: number): string => new Intl.NumberFormat("en-US").format(n);

const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn },
] as const;

describe.each(apps)("KU3: counts on the $name report", ({ config, messages }) => {
  const { cities } = citiesOf(config.app);
  const mode = sentenceMode(config.report.parts);

  it("the view's counts and severity rows equal the summary", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages, locale: "en" });
        const summary = report.summary;
        if (summary === undefined) {
          expect(view.counts).toBeUndefined();
          return;
        }
        expect(view.counts).toEqual({ total: summary.total, open: summary.open, closed: summary.closed, other: summary.total - summary.open - summary.closed, ...(summary.mostRecent === undefined ? {} : { mostRecent: summary.mostRecent }) });
        expect(view.severityRows.reduce((n, r) => n + r.open, 0)).toBe(summary.open);
        expect(view.severityRows.reduce((n, r) => n + r.closed, 0)).toBe(summary.closed);
        expect(view.severityRows.reduce((n, r) => n + r.open + r.closed + r.other, 0)).toBe(summary.total);
        for (const row of view.severityRows) expect(row.open).toBe(summary.bySeverity[row.severity].open);
      }),
      RUNS,
    );
  });

  it("the plain sentence states the count of its mode, from the app's wording", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(reportArb(cities, { records: "some" }), ({ city, report }) => {
        const summary = report.summary;
        if (summary?.mostRecent === undefined) throw new Error("the case has records, so it has a summary");
        const sentences = plainSentences(summary, mode, messages, "en", num);
        const dates = { month: formatMonthYear(summary.mostRecent.eventDate, "en"), date: formatCalendarDate(summary.mostRecent.eventDate, "en", "long") };
        if (sentences === undefined) throw new Error("no sentences");
        if (mode === "open") {
          expect(sentences.count).toBe(summary.open);
          const expected = summary.open === 0 ? (messages.report.sentenceNoneOpen as string) : fillText("en", messages.report.sentence, { count: summary.open }, num);
          expect(sentences.sentence).toBe(expected);
          if (summary.open > 0) expect(sentences.sentence).toContain(num(summary.open));
          const supporting = summary.closed === 0 ? fillText("en", messages.report.supportingNoneClosed as string, dates) : fillText("en", messages.report.supporting, { count: summary.closed, ...dates }, num);
          expect(sentences.supporting).toBe(supporting);
        } else {
          expect(sentences.count).toBe(summary.total);
          expect(sentences.sentence).toContain(num(summary.total));
          expect(sentences.supporting).toBe(fillText("en", messages.report.supporting, { count: summary.total, ...dates }, num));
        }
        const view = reportView(report, { city, glossary: [], messages, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en">
            <SummaryPart view={view} messages={messages} mode={mode} sourcesHref="#sources" />
          </UiProvider>,
        );
        expect(html).toContain(escaped(sentences.sentence));
        expect(html).toContain(escaped(sentences.supporting));
        expect(html).toContain(`>${escaped(t("en", "count.open", { count: summary.open }, num))}<`);
        expect(html).toContain(`>${escaped(t("en", "count.closed", { count: summary.closed }, num))}<`);
        const other = summary.total - summary.open - summary.closed;
        expect(html.includes(escaped(t("en", "count.other", { count: other }, num)))).toBe(other > 0);
        expect(html).toContain(`dateTime="${summary.mostRecent.eventDate}"`);
        expect(html).toContain('href="#sources"');
      }),
      RUNS,
    );
  });
});
