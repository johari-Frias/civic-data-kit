import { en } from "./en";
import { es } from "./es";
import { FORMAT_LOCALE, placeholdersOf, type Catalogue, type Locale, type Message, type MessageKey, type Plural } from "./keys";

export type Params = Record<string, string | number>;

const CATALOGUES: Record<Locale, Catalogue> = { en, es };

/** The plural categories a locale uses, read from the platform (`Intl`) so that no list is written by hand. */
export function pluralCategories(locale: Locale): Intl.LDMLPluralRule[] {
  return new Intl.PluralRules(FORMAT_LOCALE[locale]).resolvedOptions().pluralCategories as Intl.LDMLPluralRule[];
}

function formOf(locale: Locale, key: MessageKey, message: Plural, count: unknown): string {
  if (typeof count !== "number" || !Number.isFinite(count)) {
    throw new Error(`t("${key}"): the plural message needs a numeric "count" parameter`);
  }
  const category = new Intl.PluralRules(FORMAT_LOCALE[locale]).select(count);
  return message[category] ?? message.other;
}

/**
 * The text of a message for a locale, with its `{placeholders}` filled. A plural message is chosen with
 * `Intl.PluralRules` from the `count` parameter. A missing parameter is an error that names the key and the
 * placeholder, so no `{placeholder}` ever reaches a screen. `formatNumber`, when given, writes numeric parameters
 * (UiProvider passes the locale's `Intl.NumberFormat`, so "1,234 open" is grouped as the language groups it).
 */
export function t(locale: Locale, key: MessageKey, params: Params = {}, formatNumber?: (value: number) => string): string {
  const message: Message = CATALOGUES[locale][key];
  const text = typeof message === "string" ? message : formOf(locale, key, message, params.count);
  const missing = placeholdersOf(text).filter((name) => !Object.hasOwn(params, name));
  if (missing.length > 0) throw new Error(`t("${key}"): missing parameter ${missing.map((m) => `"${m}"`).join(", ")}`);
  return text.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, name: string) => {
    const value = params[name];
    return typeof value === "number" && formatNumber !== undefined ? formatNumber(value) : String(value);
  });
}

export function catalogueOf(locale: Locale): Catalogue {
  return CATALOGUES[locale];
}
