/**
 * The view of the Glossary screen (kit-ui design.md "Glossary screen", S3; requirement 10): for each city of the app,
 * in name order, the app's datasets that have reviewed entries, in the city's mapping order, each with its name and
 * its reviewed entries in the glossary's order: the plain explanation in the active language and the source text
 * unchanged. Entries that are not reviewed are left out here as well, although the city bundle holds none
 * (requirement 3.3), so a draft never reaches the screen (requirement 10.2, property KU12).
 */
import type { LiveCity } from "@civic-data-kit/adapters";
import type { GlossaryEntry } from "@civic-data-kit/core";
import { t } from "../../messages/format";
import type { Locale } from "../../messages/keys";
import type { AppMessages } from "../app-messages";
import { datasetName } from "./datasets";

export interface GlossaryRow {
  category: string;
  /** The plain explanation in the active language. */
  plain: string;
  /** The city's standard wording, unchanged. */
  sourceText: string;
}

export interface GlossaryDataset {
  datasetKey: string;
  name: string;
  entries: GlossaryRow[];
}

export interface GlossaryCity {
  key: string;
  name: string;
  terms: { url: string; disclaimer: string };
  /** Only the datasets with at least one reviewed entry. Empty when the city has none (requirement 10.3). */
  datasets: GlossaryDataset[];
}

export function glossaryView(cities: readonly LiveCity[], glossaries: ReadonlyMap<string, readonly GlossaryEntry[]>, ctx: { messages: AppMessages; locale: Locale }): GlossaryCity[] {
  return [...cities]
    .sort((a, b) => a.city.name.localeCompare(b.city.name, "en"))
    .map((live) => {
      const reviewed = (glossaries.get(live.city.key) ?? []).filter((entry) => entry.reviewed);
      const datasets = live.mappings.flatMap((mapping): GlossaryDataset[] => {
        const entries = reviewed.filter((entry) => entry.datasetKey === mapping.datasetKey).map((entry) => ({ category: entry.category, plain: entry.plain[ctx.locale], sourceText: entry.sourceText }));
        return entries.length === 0 ? [] : [{ datasetKey: mapping.datasetKey, name: datasetName(ctx.messages, live.city, mapping, ctx.locale), entries }];
      });
      return { key: live.city.key, name: live.city.name, terms: { url: live.city.terms.url, disclaimer: live.city.terms.disclaimer }, datasets };
    });
}

/** The Glossary page's title, for the route's metadata. */
export function glossaryTitle(locale: Locale): string {
  return t(locale, "screen.glossary.title");
}
