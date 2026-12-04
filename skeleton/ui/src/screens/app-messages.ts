/**
 * App wording (kit-ui design.md "App wording"): the text that differs per app arrives from the app's `messages/en.ts`
 * and `messages/es.ts`, typed by `AppMessages`. The same placeholder and plural rules as the `skeleton/ui` catalogues
 * apply, and `wordingProblems` checks two languages of an app's wording against each other (design-system DS11
 * applied to app wording).
 */
import { QUESTION_RULES } from "@civic-data-kit/core";
import { FORMAT_LOCALE, placeholdersOf, type Locale, type Plural } from "../messages/keys";
import { pluralCategories, type Params } from "../messages/format";
import type { AppConfig } from "./config";

/** A text of the app's wording: one string, or a plural message chosen with `Intl.PluralRules` on `count`. */
export type Text = string | Plural;

export interface AppMessages {
  /** Top bar, page titles, link previews. */
  appName: string;
  description: string;
  /** The Home footer link: "Checking a restaurant instead?" and "Open Inspection Finder". */
  otherApp: { prompt: string; name: string };
  home: { headline: string; intro: string; searchLabel: string; searchPlaceholder: string; searchSubmit: string; resultsHeading: string };
  report: {
    title: string;
    sentence: Text;
    supporting: Text;
    allHeading: string;
    /** Used with the `open-records` part (required when the app lists it): the sentence when nothing is open. */
    sentenceNoneOpen?: string;
    /** Used with the `open-records` part: the supporting sentence when no record was closed. */
    supportingNoneClosed?: string;
    openHeading?: string;
    noneOpen?: string;
    seeAll?: Text;
  };
  /** Dataset key to the app's name for it. A dataset without a name here gets "{city} {kind} records". */
  datasets: Partial<Record<string, string>>;
  /** Wording of the app's own parts (questions, inspections). */
  parts?: Record<string, Record<string, Text>>;
}

/** The report keys each part needs beyond the ones every app has. */
const PART_NEEDS: Partial<Record<AppConfig["report"]["parts"][number], ReadonlyArray<keyof AppMessages["report"]>>> = {
  "open-records": ["sentenceNoneOpen", "supportingNoneClosed", "openHeading", "noneOpen", "seeAll"],
};

/** The texts of `parts` each part needs, as group and key: plain texts, not plural messages. */
const PART_TEXTS: Partial<Record<AppConfig["report"]["parts"][number], ReadonlyArray<readonly [string, string]>>> = {
  serious: [["serious", "heading"], ["serious", "none"]],
  "timeline-history": [["history", "heading"]],
  questions: [["questions", "heading"]],
};

/**
 * The texts of `parts` each part needs that may be plural messages: the wording of each question rule of decision 002
 * (lease-check requirement 13.3). `heading` of the questions part is a plain text, in `PART_TEXTS`.
 */
const PART_PLURAL_TEXTS: Partial<Record<AppConfig["report"]["parts"][number], ReadonlyArray<readonly [string, string]>>> = {
  questions: QUESTION_RULES.map((rule) => ["questions", rule] as const),
};

/**
 * Throws when the wording lacks a text that the configured parts show, naming each one, so the build fails
 * (kit-ui "Error handling").
 */
export function checkAppWording(config: AppConfig, messages: AppMessages): AppMessages {
  const missing = config.report.parts.flatMap((part) => [
    ...(PART_NEEDS[part] ?? []).filter((key) => messages.report[key] === undefined).map((key) => `report.${key} (for the "${part}" part)`),
    ...(PART_TEXTS[part] ?? []).filter(([group, key]) => typeof messages.parts?.[group]?.[key] !== "string").map(([group, key]) => `parts.${group}.${key} (for the "${part}" part)`),
    ...(PART_PLURAL_TEXTS[part] ?? []).filter(([group, key]) => { const text = messages.parts?.[group]?.[key]; return typeof text !== "string" && !isPlural(text); }).map(([group, key]) => `parts.${group}.${key} (for the "${part}" part)`),
  ]);
  if (missing.length > 0) throw new Error(`The app wording lacks:\n${missing.map((m) => `  ${m}`).join("\n")}`);
  return messages;
}

function isPlural(value: unknown): value is Plural {
  return typeof value === "object" && value !== null && !Array.isArray(value) && typeof (value as Record<string, unknown>).other === "string" && Object.values(value).every((v) => typeof v === "string");
}

function placeholdersOfText(text: Text): string[] {
  const texts = typeof text === "string" ? [text] : Object.values(text);
  return [...new Set(texts.flatMap(placeholdersOf))].sort();
}

/** Every text of a wording object, by its dotted key. */
function leaves(value: unknown, prefix = ""): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (typeof value === "string" || isPlural(value)) {
    out.set(prefix, value);
    return out;
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    for (const [key, inner] of Object.entries(value)) for (const [k, v] of leaves(inner, prefix === "" ? key : `${prefix}.${key}`)) out.set(k, v);
    return out;
  }
  out.set(prefix, value);
  return out;
}

/** The problems of one language's wording on its own: plural forms and the count in plural messages. */
function formProblems(locale: Locale, texts: Map<string, unknown>): string[] {
  const needed = pluralCategories(locale);
  const problems: string[] = [];
  for (const [key, value] of texts) {
    if (typeof value === "string") continue;
    if (!isPlural(value)) {
      problems.push(`${locale} ${key}: is neither a text nor a plural message`);
      continue;
    }
    for (const category of needed) if (typeof value[category] !== "string") problems.push(`${locale} ${key}: needs the plural form "${category}"`);
    for (const [category, text] of Object.entries(value)) {
      if (!needed.includes(category as Intl.LDMLPluralRule)) problems.push(`${locale} ${key}: has the plural form "${category}", which ${FORMAT_LOCALE[locale]} does not use`);
      if (!placeholdersOf(text).includes("count")) problems.push(`${locale} ${key}: the plural form "${category}" does not hold {count}`);
    }
  }
  return problems;
}

/**
 * The differences between two languages of an app's wording: keys in one and not the other, a text in one and a
 * plural message in the other, different placeholders, and plural messages without every form the language uses or
 * without `{count}`. An empty list means the two agree (lease-check LC3, inspection-finder IF5).
 */
export function wordingProblems(a: { locale: Locale; messages: unknown }, b: { locale: Locale; messages: unknown }): string[] {
  const left = leaves(a.messages);
  const right = leaves(b.messages);
  const problems: string[] = [];
  for (const key of left.keys()) if (!right.has(key)) problems.push(`${b.locale} lacks ${key}`);
  for (const key of right.keys()) if (!left.has(key)) problems.push(`${a.locale} lacks ${key}`);
  for (const [key, x] of left) {
    const y = right.get(key);
    if (y === undefined) continue;
    if (typeof x !== typeof y) {
      problems.push(`${key}: is a ${typeof x === "string" ? "text" : "plural message"} in ${a.locale} and not in ${b.locale}`);
      continue;
    }
    if ((typeof x === "string" || isPlural(x)) && (typeof y === "string" || isPlural(y))) {
      const px = placeholdersOfText(x);
      const py = placeholdersOfText(y);
      if (px.join() !== py.join()) problems.push(`${key}: placeholders ${JSON.stringify(px)} in ${a.locale}, ${JSON.stringify(py)} in ${b.locale}`);
    }
  }
  return [...problems, ...formProblems(a.locale, left), ...formProblems(b.locale, right)];
}

/** Fills a text of the app's wording: the plural form chosen with `Intl.PluralRules` on `count`, then the placeholders. */
export function fillText(locale: Locale, text: Text, params: Params = {}, formatNumber?: (value: number) => string): string {
  let chosen: string;
  if (typeof text === "string") chosen = text;
  else {
    const count = params.count;
    if (typeof count !== "number" || !Number.isFinite(count)) throw new Error('fillText: a plural message needs a numeric "count" parameter');
    chosen = text[new Intl.PluralRules(FORMAT_LOCALE[locale]).select(count)] ?? text.other;
  }
  const missing = placeholdersOf(chosen).filter((name) => !Object.hasOwn(params, name));
  if (missing.length > 0) throw new Error(`fillText: missing parameter ${missing.map((m) => `"${m}"`).join(", ")}`);
  return chosen.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, name: string) => {
    const value = params[name];
    return typeof value === "number" && formatNumber !== undefined ? formatNumber(value) : String(value);
  });
}
