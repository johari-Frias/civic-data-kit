/**
 * kit-ui task 8.1: the Method and sources screen, rendered to static markup with both apps' real configuration,
 * wording and city bundles, plus one made-up city with its own severity labels (requirements 11.1 to 11.5, 22.1).
 */
import type { LiveCity } from "@civic-data-kit/adapters";
import type { Mapping } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import type { AppMessages } from "../../src/screens/app-messages";
import type { AppConfig } from "../../src/screens/config";
import { liveCitiesOf, type CityBundleJson } from "../../src/screens/data";
import { datasetName } from "../../src/screens/logic/datasets";
import { methodTitle, methodView } from "../../src/screens/logic/method-view";
import { MethodScreen } from "../../src/screens/method";
import { METHOD_PATH } from "../../src/screens/shell";
import { citiesOf } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

/**
 * A made-up city for the tests only: a copy of New York's Lease Check bundle under another key, with severity labels
 * of its own, so that a label can be checked to appear under its own city and nowhere else.
 */
function testville(bundles: readonly CityBundleJson[]): CityBundleJson {
  const nyc = bundles.find((b) => b.key === "nyc");
  if (nyc === undefined) throw new Error("the nyc bundle is missing");
  const city = { ...(nyc.city as Record<string, unknown>), key: "testville", name: "Testville", terms: { url: "https://testville.example.org/terms", disclaimer: "Testville publishes these data as they are." } };
  const mappings = nyc.mappings.map((raw) => {
    const m = structuredClone(raw) as Mapping & Record<string, unknown>;
    m.city = "testville";
    if (m.severity.rule === "map") m.severity = { ...m.severity, map: { Serious: "high", Minor: "low" }, default: "info" };
    return m;
  });
  return { key: "testville", city, mappings, glossary: [], snapshots: [] };
}

const APPS = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn, bundles: citiesOf("lease-check").bundles },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn, bundles: citiesOf("inspection-finder").bundles },
] as const;

function render(config: AppConfig, messages: AppMessages, bundles: readonly CityBundleJson[]): string {
  return renderToStaticMarkup(
    <UiProvider locale="en">
      <MethodScreen config={config} messages={messages} bundles={bundles} />
    </UiProvider>,
  );
}

/** The markup between one card heading and the next card heading (or the end of `main`). */
function card(html: string, heading: string): string {
  const start = html.indexOf(`>${escaped(heading)}</h2>`);
  if (start === -1) throw new Error(`no card "${heading}"`);
  const next = html.indexOf("</h2>", start + heading.length + 6);
  const end = next === -1 ? html.indexOf("</main>", start) : next;
  return html.slice(start, end);
}

/** The inner markup of each city's part of a card, by city key. City parts hold no nested section. */
function cityParts(cardHtml: string): Map<string, string> {
  const parts = new Map<string, string>();
  for (const m of cardHtml.matchAll(/<section[^>]*data-city="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)) parts.set(m[1] as string, m[2] as string);
  return parts;
}

/** The inner markup of each dataset's block in a city part, by dataset key. */
function datasetParts(cityHtml: string): Map<string, string> {
  const parts = new Map<string, string>();
  const starts = [...cityHtml.matchAll(/<div[^>]*data-dataset="([^"]+)"[^>]*>/g)];
  starts.forEach((m, i) => parts.set(m[1] as string, cityHtml.slice((m.index as number) + m[0].length, i + 1 < starts.length ? (starts[i + 1]?.index as number) : cityHtml.length)));
  return parts;
}

const terms = (html: string): string[] => [...html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>/g)].map((m) => m[1] as string);

describe("MethodScreen", () => {
  describe.each(APPS)("$name", ({ config, messages, bundles }) => {
    const all = [...bundles, testville(bundles)];
    const html = render(config, messages, all);
    const cities: LiveCity[] = liveCitiesOf(all);

    it("has the screen title as the page's one top-level heading and the cards in the designed order", () => {
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toContain(`>${escaped(methodTitle("en"))}</h1>`);
      const order = ["screen.method.loading.heading", "screen.method.severity.heading", "screen.method.sources.heading", "screen.method.terms.heading"].map((k) => html.indexOf(`>${escaped(en[k as keyof typeof en] as string)}</h2>`));
      expect(order.every((i) => i > -1)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it("explains how the data is loaded: live reads, saved copies with their date, incomplete reports, out-of-date data", () => {
      const part = card(html, en["screen.method.loading.heading"]);
      for (const key of ["screen.method.loading.live", "screen.method.loading.snapshot", "screen.method.loading.incomplete", "screen.method.loading.stale"] as const) expect(part).toContain(escaped(en[key]));
    });

    it("lists every dataset of every city with its name, the city's page, how often it is updated, when it counts as out of date, and its notice", () => {
      const parts = cityParts(card(html, en["screen.method.sources.heading"]));
      expect([...parts.keys()].sort()).toEqual(cities.map((c) => c.city.key).sort());
      for (const { city, mappings } of cities) {
        const datasets = datasetParts(parts.get(city.key) as string);
        const appMappings = mappings.filter((m) => m.app === config.app);
        expect(appMappings.length).toBeGreaterThan(0);
        expect([...datasets.keys()].sort()).toEqual(appMappings.map((m) => m.datasetKey).sort());
        for (const m of appMappings) {
          const block = datasets.get(m.datasetKey) as string;
          expect(block).toContain(`>${escaped(datasetName(messages, city, m, "en"))}</h4>`);
          expect(block).toContain(`href="${escaped(m.source.landingUrl)}"`);
          expect(block).toContain(escaped(en["screen.sources.cityPage"]));
          expect(block).toContain(escaped(en[`screen.method.update.${m.freshness.expectedUpdate}`]));
          expect(block).toContain(`>${m.freshness.staleAfterDays} ${m.freshness.staleAfterDays === 1 ? "day" : "days"}</dd>`);
          expect(block).toContain(`>${m.firstYear}</span>`);
          if (m.notice === undefined) expect(block).not.toContain(escaped(en["record.cityWrote"]));
          else expect(block).toContain(`${escaped(en["record.cityWrote"])}</p><p class="font-body text-official text-text">${escaped(m.notice)}</p>`);
        }
      }
    });

    it("shows each city's severity labels under that city only, with the shared level each is shown at", () => {
      const part = card(html, en["screen.method.severity.heading"]);
      for (const level of ["high", "medium", "low", "info", "unknown"] as const) expect(part).toContain(escaped(en[`screen.method.level.${level}`]));
      const parts = cityParts(part);
      expect([...parts.keys()].sort()).toEqual(cities.map((c) => c.city.key).sort());
      const labelsOf = (c: LiveCity): Set<string> =>
        new Set(c.mappings.filter((m) => m.app === config.app).flatMap((m) => (m.severity.rule === "map" ? Object.keys(m.severity.map) : [])));
      for (const c of cities) {
        const shown = terms(parts.get(c.city.key) as string);
        const own = labelsOf(c);
        for (const label of own) expect(shown).toContain(escaped(label));
        for (const other of cities.filter((o) => o.city.key !== c.city.key)) {
          for (const label of labelsOf(other)) if (!own.has(label)) expect(shown).not.toContain(escaped(label));
        }
        for (const m of c.mappings.filter((x) => x.app === config.app)) {
          const block = datasetParts(parts.get(c.city.key) as string).get(m.datasetKey) as string;
          if (m.severity.rule === "map") {
            for (const [label, level] of Object.entries(m.severity.map)) expect(block).toContain(`>${escaped(label)}</dt><dd class="font-body text-body text-text">${escaped(en[`severity.${level}`])}</dd>`);
            expect(block).toContain(`>${escaped(en["screen.method.severity.other"])}</dt><dd class="font-body text-body text-text">${escaped(en[`severity.${m.severity.default ?? "unknown"}`])}</dd>`);
          } else {
            expect(block).toContain(escaped(en["screen.method.severity.none"].replace("{level}", en["severity.unknown"])));
            expect(block.includes(escaped(en["screen.method.severity.noneLabel"]))).toBe(m.severity.labelField !== undefined);
          }
        }
      }
      // No sentence compares cities: each city's part names no other city.
      for (const c of cities) for (const o of cities) if (o !== c) expect(parts.get(c.city.key)).not.toContain(escaped(o.city.name));
    });

    it("shows each city's disclaimer unchanged after \"The city wrote:\", and a link to its terms of use", () => {
      const parts = cityParts(card(html, en["screen.method.terms.heading"]));
      expect([...parts.keys()].sort()).toEqual(cities.map((c) => c.city.key).sort());
      for (const { city } of cities) {
        const part = parts.get(city.key) as string;
        expect(part).toContain(`>${escaped(`The city wrote: ${city.terms.disclaimer}`)}</p>`);
        expect(part).toContain(`href="${escaped(city.terms.url)}"`);
        expect(part).toContain(`>${escaped(`${city.name}'s terms of use`)}</a>`);
      }
    });

    it("shows no comparison section while the comparison or warehouse switch is off", () => {
      expect(config.switches.comparison && config.switches.warehouse).toBe(false);
      expect(html).not.toContain(escaped(en["screen.method.comparison.heading"]));
      for (const switches of [{ warehouse: true, comparison: false }]) {
        const on: AppConfig = { ...config, switches: { ...config.switches, ...switches }, services: { warehouseUrl: "https://warehouse.example.org" } };
        expect(render(on, messages, bundles)).not.toContain(escaped(en["screen.method.comparison.heading"]));
      }
    });

    it("refuses to render with both comparison switches on until the comparison section exists (kit-ui task 19.5)", () => {
      const on: AppConfig = { ...config, switches: { ...config.switches, warehouse: true, comparison: true }, services: { warehouseUrl: "https://warehouse.example.org" } };
      expect(() => render(on, messages, bundles)).toThrow(/task 19\.5/);
    });

    it("has the footer link to Method and sources marked as the current page, and the fixed disclaimer", () => {
      expect(html).toContain(`href="${METHOD_PATH}"`);
      expect(html).toMatch(new RegExp(`<a[^>]*href="${METHOD_PATH}"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="${METHOD_PATH}"`));
      expect(html).toContain(escaped(en["footer.disclaimer"]));
    });
  });

  it("orders the cities by name, as the city picker does", () => {
    const { bundles } = APPS[0];
    const view = methodView(liveCitiesOf([...bundles, testville(bundles)]), { config: leaseConfig, messages: leaseEn, locale: "en" });
    const names = view.cities.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(view.comparison).toBe(false);
  });
});
