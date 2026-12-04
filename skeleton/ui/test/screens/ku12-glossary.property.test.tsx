/**
 * Property KU12 (kit-ui task 11.2; requirements 10.1, 10.2; design.md "Correctness properties"): for any glossary,
 * the Glossary screen shows exactly the reviewed entries of the app's datasets, grouped by dataset in the city's
 * mapping order, each with its plain explanation and with source text equal to the entry's; it shows no entry that is
 * not reviewed, and no entry of a dataset the app does not read; and it says that none were reviewed exactly when
 * there is no such entry. Checked on `glossaryView` for every city in both languages, and on the screen as rendered.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import type { GlossaryEntry } from "@civic-data-kit/core";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import type { AppMessages } from "../../src/screens/app-messages";
import { liveCitiesOf, type CityBundleJson } from "../../src/screens/data";
import { GlossaryScreen } from "../../src/screens/glossary";
import { glossaryView } from "../../src/screens/logic/glossary-view";
import { citiesOf, RUNS } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");

const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn as AppMessages, other: "restaurant-inspections" },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn as AppMessages, other: "housing-violations" },
] as const;

/** Words with the characters markup escapes, so "unchanged" is checked on them too. */
const wordArb = fc.constantFrom("leak", "heat", "rats", "door", "paint", "A&B", "\"smoke\"", "it's", "<none>", "§27-2005", "señal");
const textArb = fc.array(wordArb, { minLength: 1, maxLength: 5 }).map((words) => words.join(" "));

/** The mapped datasets of the app for a city, and one dataset key the app does not read. */
function entriesArb(datasetKeys: readonly string[], other: string, cityKey: string): fc.Arbitrary<GlossaryEntry[]> {
  const entry = fc.record({
    datasetKey: fc.constantFrom(...datasetKeys, other),
    category: fc.constantFrom("A1", "B2", "C3", "D4", "E5", "F6", "G7"),
    en: textArb,
    es: textArb,
    source: textArb,
    reviewed: fc.boolean(),
  });
  return fc
    .uniqueArray(entry, { maxLength: 12, selector: (e) => `${e.datasetKey}|${e.category}` })
    .map((list) =>
      // A token unique to each entry, so an entry that should not be shown can be looked for in the markup.
      list.map((e, i) => ({
        datasetKey: e.datasetKey,
        category: e.category,
        plain: { en: `${e.en} zq${cityKey}${i}en`, es: `${e.es} zq${cityKey}${i}es` },
        sourceText: `${e.source} zq${cityKey}${i}src`,
        reviewedBy: e.reviewed ? "housing inspector" : "",
        reviewed: e.reviewed,
      })),
    );
}

describe.each(apps)("KU12: the Glossary screen of $name", ({ name, config, messages, other }) => {
  const { bundles } = citiesOf(name);
  const casesArb = fc
    .subarray(bundles, { minLength: 1 })
    .chain((chosen) => fc.tuple(...chosen.map((b) => entriesArb(liveCitiesOf([b])[0]?.mappings.map((m) => m.datasetKey) ?? [], other, b.key))).map((glossaries) => chosen.map((b, i): CityBundleJson => ({ ...b, glossary: glossaries[i] as GlossaryEntry[] }))));

  /** What the screen must show for a city: its reviewed entries of the app's datasets, by dataset in mapping order. */
  function expected(bundle: CityBundleJson): Array<{ datasetKey: string; entries: GlossaryEntry[] }> {
    const live = liveCitiesOf([bundle])[0];
    const entries = bundle.glossary as GlossaryEntry[];
    return (live?.mappings ?? []).map((m) => ({ datasetKey: m.datasetKey, entries: entries.filter((e) => e.reviewed && e.datasetKey === m.datasetKey) })).filter((d) => d.entries.length > 0);
  }

  it("glossaryView: every city, both languages, exactly the reviewed entries of the app's datasets", () => {
    fc.assert(
      fc.property(casesArb, fc.constantFrom("en" as const, "es" as const), (chosen, locale) => {
        const cities = liveCitiesOf(chosen);
        const glossaries = new Map(chosen.map((b) => [b.key, b.glossary as GlossaryEntry[]]));
        const view = glossaryView(cities, glossaries, { messages, locale });
        expect(view.map((c) => c.key).sort()).toEqual(chosen.map((b) => b.key).sort());
        for (const city of view) {
          const bundle = chosen.find((b) => b.key === city.key) as CityBundleJson;
          expect(city.datasets.map((d) => ({ datasetKey: d.datasetKey, entries: d.entries }))).toEqual(
            expected(bundle).map((d) => ({ datasetKey: d.datasetKey, entries: d.entries.map((e) => ({ category: e.category, plain: e.plain[locale], sourceText: e.sourceText })) })),
          );
        }
      }),
      RUNS,
    );
  });

  it("the rendered screen: the chosen city's reviewed entries, source text unchanged, nothing else", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(casesArb, (chosen) => {
        const html = renderToStaticMarkup(
          <UiProvider locale="en">
            <GlossaryScreen config={config} messages={messages} bundles={chosen} />
          </UiProvider>,
        );
        // The server renders the first city by name.
        const first = [...chosen].sort((a, b) => (a.city as { name: string }).name.localeCompare((b.city as { name: string }).name, "en"))[0] as CityBundleJson;
        const want = expected(first);
        const shown = want.flatMap((d) => d.entries);

        expect(html.match(/data-category="/g)?.length ?? 0).toBe(shown.length);
        expect(html.match(/data-dataset="/g)?.length ?? 0).toBe(want.length);
        let at = -1;
        for (const d of want) {
          const start = html.indexOf(`data-dataset="${d.datasetKey}"`);
          expect(start).toBeGreaterThan(at);
          at = start;
          const section = html.slice(start, html.indexOf("</section>", start));
          for (const e of d.entries) {
            const row = new RegExp(`<li[^>]*data-category="${e.category}"[^>]*><p[^>]*>([^<]*)</p><p[^>]*>([^<]*)</p><p[^>]*>([^<]*)</p></li>`).exec(section);
            expect(row, `the row of ${e.datasetKey} ${e.category}`).not.toBeNull();
            expect(row?.[1]).toBe(escaped(e.plain.en));
            expect(row?.[2]).toBe(escaped(en["record.standardWording"]));
            expect(row?.[3]).toBe(escaped(e.sourceText));
          }
        }
        // No other entry, of this city or another, appears in any form.
        for (const bundle of chosen) {
          (bundle.glossary as GlossaryEntry[]).forEach((e) => {
            const own = bundle === first && shown.includes(e);
            const token = /zq\S+src$/.exec(e.sourceText)?.[0] as string;
            expect(html.includes(token)).toBe(own);
          });
        }
        const none = escaped(en["screen.glossary.none"].replace("{city}", (first.city as { name: string }).name));
        expect(html.includes(none)).toBe(shown.length === 0);
      }),
      RUNS,
    );
  });
});
