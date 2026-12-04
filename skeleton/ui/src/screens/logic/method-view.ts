/**
 * The view of the Method and sources screen (kit-ui design.md "Method and sources screen", S4): for each city of the
 * app, in name order, each dataset with its name, the city's page, how often the city updates it, after how many days
 * it counts as out of date, its first year, its notice, and what its severity rule shows; and each city's own
 * disclaimer and terms. Every value comes from the city bundles read at build time, so a new city needs no change
 * here (requirement 3.5). Each city is its own list, and nothing in the view compares cities (requirement 11.2).
 */
import { SEVERITIES, type City, type Mapping, type Severity } from "@civic-data-kit/core";
import type { LiveCity } from "@civic-data-kit/adapters";
import { t } from "../../messages/format";
import type { Locale } from "../../messages/keys";
import type { AppMessages } from "../app-messages";
import { isOn, type AppConfig } from "../config";
import { datasetName } from "./datasets";

/** How the city's own labels show at the shared levels, for one dataset. */
export type MethodSeverity =
  /** `map`: each of the city's labels with its shared level, in level order then label order, and the level any other label gets. */
  | { rule: "map"; labels: Array<{ label: string; level: Severity }>; otherLevel: Severity }
  /** `none`: every record is "Not rated"; `keepsLabel` when the city's own label is still shown as published. */
  | { rule: "none"; keepsLabel: boolean };

export interface MethodDataset {
  datasetKey: string;
  name: string;
  landingUrl: string;
  expectedUpdate: Mapping["freshness"]["expectedUpdate"];
  staleAfterDays: number;
  firstYear: number;
  /** The mapping's notice, shown unchanged after "The city wrote:". */
  notice?: string;
  severity: MethodSeverity;
}

export interface MethodCity {
  key: string;
  name: string;
  /** The city's terms of use and disclaimer, unchanged (requirement 11.4). */
  terms: City["terms"];
  /** The app's datasets of the city, in the bundle's order (datasetKey order). */
  datasets: MethodDataset[];
}

export interface MethodView {
  /** The shared levels, in the order core defines them. */
  levels: readonly Severity[];
  cities: MethodCity[];
  /** True only when the `comparison` and `warehouse` switches are both on (requirement 11.5). */
  comparison: boolean;
}

const LEVEL_ORDER = new Map<Severity, number>(SEVERITIES.map((s, i) => [s, i]));

function severityOf(rule: Mapping["severity"]): MethodSeverity {
  if (rule.rule === "none") return { rule: "none", keepsLabel: rule.labelField !== undefined };
  const labels = Object.entries(rule.map)
    .map(([label, level]) => ({ label, level }))
    .sort((a, b) => (LEVEL_ORDER.get(a.level) as number) - (LEVEL_ORDER.get(b.level) as number) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  // A label not in the table gets the rule's default, or "unknown" without one (core's mapSeverity).
  return { rule: "map", labels, otherLevel: rule.default ?? "unknown" };
}

function datasetOf(messages: AppMessages, city: City, mapping: Mapping, locale: Locale): MethodDataset {
  const dataset: MethodDataset = {
    datasetKey: mapping.datasetKey,
    name: datasetName(messages, city, mapping, locale),
    landingUrl: mapping.source.landingUrl,
    expectedUpdate: mapping.freshness.expectedUpdate,
    staleAfterDays: mapping.freshness.staleAfterDays,
    firstYear: mapping.firstYear,
    severity: severityOf(mapping.severity),
  };
  if (mapping.notice !== undefined) dataset.notice = mapping.notice;
  return dataset;
}

/** The Method and sources view of the app's cities. Cities are ordered by name, as the city picker lists them. */
export function methodView(cities: readonly LiveCity[], ctx: { config: AppConfig; messages: AppMessages; locale: Locale }): MethodView {
  const ordered = [...cities].sort((a, b) => a.city.name.localeCompare(b.city.name, "en") || (a.city.key < b.city.key ? -1 : 1));
  return {
    levels: SEVERITIES,
    cities: ordered.map(({ city, mappings }) => ({
      key: city.key,
      name: city.name,
      terms: city.terms,
      datasets: mappings.filter((m) => m.app === ctx.config.app).map((m) => datasetOf(ctx.messages, city, m, ctx.locale)),
    })),
    comparison: isOn(ctx.config, "comparison") && isOn(ctx.config, "warehouse"),
  };
}

/** The page title of the Method and sources screen, for the route's metadata (requirement 23.2). */
export function methodTitle(locale: Locale): string {
  return t(locale, "screen.method.title");
}
