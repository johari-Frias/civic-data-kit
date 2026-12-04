import type { en } from "./en";

export type Locale = "en" | "es";
export const LOCALES: readonly Locale[] = ["en", "es"];

/** A plural message has a form for each category the language uses, and always "other". */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | Plural;

/** Every key of the catalogues. The English catalogue defines them. */
export type MessageKey = keyof typeof en;

export type Catalogue = Record<MessageKey, Message>;

/** The locale the platform's `Intl` APIs use for each page language (design.md open question 6). */
export const FORMAT_LOCALE: Record<Locale, string> = { en: "en-US", es: "es-US" };

const PLACEHOLDER = /\{([a-zA-Z][a-zA-Z0-9]*)\}/g;

/** The names of the `{placeholders}` of a text, in order, without repeats. */
export function placeholdersOf(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1] as string))];
}

/** The placeholder names of a message: for a plural message, the union over its forms. */
export function messagePlaceholders(message: Message): string[] {
  const texts = typeof message === "string" ? [message] : Object.values(message);
  return [...new Set(texts.flatMap(placeholdersOf))].sort();
}
