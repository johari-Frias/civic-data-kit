/**
 * kit-ui task 14.2, property KU11 (requirements 27.2 to 27.4): for any report and any filter or focus state, the print
 * view holds every record once with its source address written out, the footer disclaimer and the city's terms, and
 * no control. Checked on the report as rendered to markup while printing, for both apps: the printed parts hold no
 * control, and every control of the screen sits inside an element that is hidden in print.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import { ALL_RECORDS_ID, focusedRecordsHash, newestFirst, reportView } from "../../src/screens/logic/report-view";
import { printView } from "../../src/screens/logic/print-view";
import { ReportFrame } from "../../src/screens/report";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const CONTROL_TAGS = new Set(["button", "input", "select", "textarea"]);

interface Element {
  tag: string;
  attrs: string;
  /** The markup from this element's start tag to its end tag. */
  start: number;
}

/**
 * Walks well-formed static markup with a stack of open elements and calls `visit` for each element's start tag with
 * the elements around it, outermost first.
 */
function walk(html: string, visit: (element: Element, ancestors: readonly Element[]) => void): void {
  const stack: Element[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
    const [, closing, tag, attrs, selfClosing] = m as unknown as [string, string, string, string, string];
    const name = tag.toLowerCase();
    if (closing === "/") {
      const at = stack.map((e) => e.tag).lastIndexOf(name);
      if (at < 0) throw new Error(`</${name}> closes nothing`);
      stack.length = at;
      continue;
    }
    const element = { tag: name, attrs, start: m.index };
    visit(element, stack);
    if (selfClosing !== "/" && !VOID.has(name)) stack.push(element);
  }
  if (stack.length > 0) throw new Error(`unclosed: ${stack.map((e) => e.tag).join(", ")}`);
}

const classOf = (e: Element): string => /class="([^"]*)"/.exec(e.attrs)?.[1] ?? "";
const isControl = (e: Element): boolean => CONTROL_TAGS.has(e.tag) || /role="(radiogroup|radio|checkbox|switch|combobox|listbox|slider)"/.test(e.attrs);
const hiddenInPrint = (e: Element): boolean => classOf(e).split(/\s+/).includes("print:hidden");
const printedPart = (e: Element): boolean => /data-print="/.test(e.attrs);

/** The markup of the element whose start tag holds `marker`, up to its end tag. */
function section(html: string, marker: string): string {
  const begin = html.indexOf(marker);
  if (begin < 0) return "";
  const open = html.lastIndexOf("<", begin);
  let depth = 0;
  let end = html.length;
  // the element's own tag name, then its matching end tag, found by counting the same tags
  const tag = /^<([a-z0-9-]+)/i.exec(html.slice(open))?.[1] ?? "div";
  const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g");
  re.lastIndex = open;
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    if (m[2] === "/") continue;
    depth += m[1] === "/" ? -1 : 1;
    if (depth === 0) {
      end = m.index + m[0].length;
      break;
    }
  }
  return html.slice(open, end);
}

const APPS = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn, cities: citiesOf("lease-check").cities },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn, cities: citiesOf("inspection-finder").cities },
] as const;

describe.each(APPS)("KU11: the printed $name report", ({ config, messages, cities }) => {
  it("holds every record once with its address, the sources, the disclaimer and the city's terms, and no control, whatever the filters or the focus", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(
        reportArb(cities).chain((c) => fc.tuple(fc.constant(c), fc.oneof(fc.constant(""), fc.constant(`#${ALL_RECORDS_ID}`), fc.subarray(c.report.records.map((r) => r.id), { minLength: c.report.records.length === 0 ? 0 : 1 }).map((ids) => focusedRecordsHash(ids.length === 0 ? ["zz"] : ids))))),
        ([{ city, report }, hash]) => {
          const view = reportView(report, { city, glossary: [], messages, locale: "en" });
          const html = renderToStaticMarkup(
            <UiProvider locale="en" now={() => new Date("2026-12-04T12:00:00Z")}>
              <ReportFrame config={config} messages={messages} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash={hash} onRetry={() => undefined} printing share={{ onShare: () => undefined, status: { kind: "copied" } }} />
            </UiProvider>,
          );

          // Every record once, newest first, with the address of its official record written out (27.2).
          const printed = section(html, 'data-print="records"');
          const ids = [...printed.matchAll(/data-print-record="([^"]*)"/g)].map((m) => m[1]);
          const expected = [...report.records].sort(newestFirst);
          expect(ids).toEqual(expected.map((r) => escaped(r.id)));
          for (const r of expected) {
            const row = section(printed, `data-print-record="${escaped(r.id)}"`);
            expect(row).toContain(`>${escaped(r.sourceUrl)}</p>`);
          }

          // The footer: the disclaimer, the city's disclaimer unchanged and its terms with their address, and every
          // source with its address (27.3).
          const footer = section(html, 'data-print="footer"');
          expect(footer).toContain(escaped(en["footer.disclaimer"]));
          expect(footer).toContain(escaped(en["footer.cityDisclaimer"].replace("{disclaimer}", city.city.terms.disclaimer)));
          expect(footer).toContain(`>${escaped(city.city.terms.url)}</p>`);
          const sources = printView(view, { appName: messages.appName }).sources;
          expect(footer.match(/data-print-source=""/g)?.length ?? 0).toBe(sources.length);
          for (const s of sources) expect(footer).toContain(`>${escaped(s.url)}</span>`);

          // The header: the app, the date printed and when the data was loaded (27.3).
          const header = section(html, 'data-print="header"');
          expect(header).toContain(escaped(messages.appName));
          expect(header).toContain("Printed Dec 4, 2026");
          if (view.freshness !== undefined) expect(header).toContain("Data loaded ");

          // No control prints (27.4): none inside the printed parts, and every other one inside an element hidden in print.
          walk(html, (element, ancestors) => {
            if (!isControl(element)) return;
            expect(ancestors.some(printedPart), `a ${element.tag} in a printed part`).toBe(false);
            expect([...ancestors, element].some(hiddenInPrint), `a ${element.tag} that prints: <${element.tag}${element.attrs}>`).toBe(true);
          });
          // With the AI switches off, no AI text is anywhere on the page.
          expect(html).not.toContain(escaped(en["ai.label"]));
        },
      ),
      RUNS,
    );
  });
});

describe("the report when not printing", () => {
  it("holds no printed part, so the screen lists each record only in its own lists", { timeout: 120_000 }, () => {
    const { cities } = APPS[0];
    fc.assert(
      fc.property(reportArb(cities, { records: "some" }), ({ city, report }) => {
        const view = reportView(report, { city, glossary: [], messages: leaseEn, locale: "en" });
        const html = renderToStaticMarkup(
          <UiProvider locale="en">
            <ReportFrame config={leaseConfig} messages={leaseEn} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "x:y:1" }, view }} hash={`#${ALL_RECORDS_ID}`} onRetry={() => undefined} />
          </UiProvider>,
        );
        expect(html).not.toContain("data-print=");
        for (const r of report.records) expect(html.split(`data-record="${escaped(r.id)}"`).length - 1).toBeLessThanOrEqual(2);
      }),
      RUNS,
    );
  });
});
