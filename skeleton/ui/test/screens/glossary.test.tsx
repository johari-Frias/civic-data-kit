/**
 * kit-ui task 11.1: the Glossary screen (S3), rendered to static markup with both apps' real configuration, wording and
 * city bundles, and with a copy of a bundle that holds reviewed entries and drafts (requirements 10.1 to 10.4, 28.2).
 * Every entry under `cities/` is a draft today, so the real bundles hold none and the screen says so.
 */
import type { GlossaryEntry } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { es } from "../../src/messages/es";
import { UiProvider } from "../../src/provider";
import type { AppMessages } from "../../src/screens/app-messages";
import { liveCitiesOf, type CityBundleJson } from "../../src/screens/data";
import { GLOSSARY_PATH, GlossaryScreen } from "../../src/screens/glossary";
import { glossaryTitle, glossaryView } from "../../src/screens/logic/glossary-view";
import { citiesOf } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn as AppMessages },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn as AppMessages },
] as const;

type CityJson = { name: string; terms: { url: string; disclaimer: string } };
const nameOf = (b: CityBundleJson): string => (b.city as CityJson).name;

describe.each(apps)("GlossaryScreen for $name", ({ name, config, messages }) => {
  const { bundles } = citiesOf(name);
  const render = (list: readonly CityBundleJson[], locale: "en" | "es" = "en"): string =>
    renderToStaticMarkup(
      <UiProvider locale={locale}>
        <GlossaryScreen config={config} messages={messages} bundles={list} />
      </UiProvider>,
    );
  const first = [...bundles].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en"))[0] as CityBundleJson;

  it("the real bundles hold no reviewed entry, so the screen says none were reviewed for the first city by name", () => {
    expect(bundles.every((b) => b.glossary.length === 0)).toBe(true);
    const html = render(bundles);
    expect(html).toContain(escaped(en["screen.glossary.none"].replace("{city}", nameOf(first))));
    expect(html).not.toContain("data-category=");
    expect(html).not.toContain(escaped(en["record.standardWording"]));
  });

  it("has the title as the one top-level heading, the city picker, the fixed disclaimer and the city's disclaimer and terms", () => {
    const html = render(bundles);
    expect(html.match(/<h1\b/g)?.length).toBe(1);
    expect(html).toContain(`${escaped(en["screen.glossary.title"])}</h1>`);
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain(escaped(nameOf(first)));
    expect(html).toContain(escaped(en["footer.disclaimer"]));
    expect(html).toContain(escaped(`The city wrote: ${(first.city as CityJson).terms.disclaimer}`));
    expect(html).toContain(`href="${(first.city as CityJson).terms.url}"`);
    expect(html).toContain('href="/method/"');
    expect(html).not.toMatch(/hreflang/i);
    expect(GLOSSARY_PATH).toBe("/glossary/");
    expect(glossaryTitle("en")).toBe(en["screen.glossary.title"]);
  });

  it("with reviewed entries: one section per dataset with them, the plain text, the label and the source text unchanged; no draft", () => {
    const live = liveCitiesOf([first])[0];
    const keys = live?.mappings.map((m) => m.datasetKey) ?? [];
    const [key] = keys;
    if (key === undefined) throw new Error("the first city has no dataset");
    const entries: GlossaryEntry[] = [
      { datasetKey: key, category: "X1", plain: { en: "The city recorded a leak.", es: "La ciudad registró una fuga." }, sourceText: "§27-2005 \"LEAK\" & DAMP", reviewedBy: "housing inspector", reviewed: true },
      { datasetKey: key, category: "X2", plain: { en: "A draft that must not show.", es: "Un borrador." }, sourceText: "DRAFT SOURCE", reviewedBy: "", reviewed: false },
    ];
    const html = render([{ ...first, glossary: entries }]);
    expect(html.match(/data-dataset="/g)?.length).toBe(1);
    expect(html).toContain(`data-dataset="${key}"`);
    expect(html).toContain(escaped("The city recorded a leak."));
    expect(html).toContain(escaped(en["record.standardWording"]));
    expect(html).toContain(`>${escaped("§27-2005 \"LEAK\" & DAMP")}</p>`);
    expect(html).not.toContain("DRAFT SOURCE");
    expect(html).not.toContain("A draft that must not show.");
    expect(html).not.toContain(escaped(en["screen.glossary.none"].replace("{city}", nameOf(first))));

    const spanish = render([{ ...first, glossary: entries }], "es");
    expect(spanish).toContain(escaped("La ciudad registró una fuga."));
    expect(spanish).toContain(escaped(es["record.standardWording"] as string));
  });

  it("glossaryView lists every city of the app by name, with no dataset when nothing is reviewed", () => {
    const view = glossaryView(liveCitiesOf(bundles), new Map(), { messages, locale: "en" });
    expect(view.map((c) => c.name)).toEqual(bundles.map(nameOf).sort((a, b) => a.localeCompare(b, "en")));
    expect(view.every((c) => c.datasets.length === 0)).toBe(true);
  });
});
