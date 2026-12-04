/**
 * Tasks 4.1 and 4.2, property DS11: the catalogues have the same keys and placeholders, every plural form the locale
 * uses, a review mark for every Spanish key, the fixed texts of plain-language.md exactly, and t() leaves no
 * placeholder behind.
 */
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { en } from "../src/messages/en";
import { es } from "../src/messages/es";
import { LOCALES, messagePlaceholders, placeholdersOf, type Locale, type Message, type MessageKey } from "../src/messages/keys";
import { catalogueOf, pluralCategories, t } from "../src/messages/format";
import { SPANISH_REVIEW } from "../src/messages/review";

const RUNS = { numRuns: 200 } as const;
const repoRoot = join(import.meta.dirname, "..", "..", "..");
const keys = Object.keys(en) as MessageKey[];

describe("DS11: the catalogues", () => {
  it("have exactly the same keys", () => {
    expect(Object.keys(es).sort()).toEqual([...keys].sort());
  });

  it("have the same placeholders for each key, and the same kind of message", () => {
    for (const key of keys) {
      const a: Message = en[key];
      const b: Message = es[key];
      expect(typeof b, key).toBe(typeof a);
      expect(messagePlaceholders(b), key).toEqual(messagePlaceholders(a));
    }
  });

  for (const locale of LOCALES) {
    it(`give each plural message every form that ${locale} uses`, () => {
      const needed = pluralCategories(locale);
      expect(needed).toContain("other");
      for (const key of keys) {
        const message = catalogueOf(locale)[key];
        if (typeof message === "string") continue;
        for (const category of needed) expect(message[category], `${locale} ${key} needs "${category}"`).toBeTypeOf("string");
        for (const category of Object.keys(message)) expect(needed, `${locale} ${key} has the unused form "${category}"`).toContain(category);
      }
    });

    it(`hold plural messages that carry the count, in ${locale}`, () => {
      for (const key of keys) {
        const message = catalogueOf(locale)[key];
        if (typeof message === "string") continue;
        for (const [category, text] of Object.entries(message)) expect(placeholdersOf(text), `${locale} ${key} ${category}`).toContain("count");
      }
    });
  }

  it("reads the platform's plural categories (English: one and other; Spanish includes many)", () => {
    expect(pluralCategories("en").sort()).toEqual(["one", "other"]);
    expect(pluralCategories("es")).toEqual(expect.arrayContaining(["one", "other"]));
  });

  it("keep no English text in the Spanish catalogue, apart from the names and units that are the same", () => {
    const same = new Set<MessageKey>(["language.en", "language.es", "filters.option", "map.distance"]);
    for (const key of keys) {
      if (same.has(key)) continue;
      expect(JSON.stringify(es[key]), `${key} is the English text`).not.toBe(JSON.stringify(en[key]));
    }
  });
});

describe("requirement 6.3: review marks", () => {
  it("lists every Spanish key, each waiting for review", () => {
    expect(Object.keys(SPANISH_REVIEW).sort()).toEqual([...keys].sort());
    for (const key of keys) expect(SPANISH_REVIEW[key], key).toBeNull();
  });
});

describe("requirement 6.4: the fixed texts of plain-language.md", () => {
  const steering = readFileSync(join(repoRoot, ".kiro", "steering", "plain-language.md"), "utf8");
  const fixed = (where: string): string => {
    const row = steering.split("\n").find((l) => l.startsWith(`| ${where} |`));
    if (row === undefined) throw new Error(`plain-language.md has no fixed text for "${where}"`);
    return (row.split("|")[2] as string).trim();
  };

  it("English uses them exactly", () => {
    expect(en["empty.none"]).toBe(fixed("Every empty state"));
    expect(en["ai.label"]).toBe(fixed("Every AI panel label"));
    expect(en["footer.disclaimer"]).toBe(fixed("Footer on every page"));
    expect(en["fresh.snapshot"]).toBe(fixed("Snapshot mode"));
  });

  it("Spanish has the translations of the design", () => {
    expect(es["empty.none"]).toBe("No se encontraron registros, y esto no prueba que no haya problemas.");
    expect(es["ai.label"]).toBe("Resumen de IA. Revise los registros de abajo.");
    expect(es["footer.disclaimer"]).toBe("Estos son los registros de la ciudad. No son un veredicto, y esto no es asesoría legal.");
    expect(es["fresh.snapshot"]).toBe("Copia guardada del {date}");
  });
});

/** Values without braces, so that a value cannot look like a placeholder. */
const value = fc.oneof(fc.string({ unit: "grapheme-ascii", maxLength: 12 }).map((s) => s.replace(/[{}]/g, "")), fc.integer({ min: 0, max: 1_000_000 }));

describe("DS11: t()", () => {
  it("leaves no placeholder behind, for any key, locale and parameters", () => {
    fc.assert(
      fc.property(fc.constantFrom(...keys), fc.constantFrom<Locale>(...LOCALES), fc.integer({ min: 0, max: 1000 }), fc.array(value, { minLength: 8, maxLength: 8 }), (key, locale, count, pool) => {
        const names = messagePlaceholders(catalogueOf(locale)[key]);
        const params: Record<string, string | number> = {};
        names.forEach((name, i) => {
          params[name] = name === "count" ? count : (pool[i % pool.length] as string | number);
        });
        const text = t(locale, key, params);
        expect(placeholdersOf(text), `${locale} ${key}: ${text}`).toEqual([]);
      }),
      RUNS,
    );
  });

  it("chooses the plural form with Intl.PluralRules", () => {
    fc.assert(
      fc.property(fc.constantFrom<Locale>(...LOCALES), fc.integer({ min: 0, max: 100_000 }), (locale, count) => {
        const category = new Intl.PluralRules(locale === "en" ? "en-US" : "es-US").select(count);
        const message = catalogueOf(locale)["count.open"];
        if (typeof message === "string") throw new Error("count.open is a plural message");
        expect(t(locale, "count.open", { count })).toBe((message[category] ?? message.other).replace("{count}", String(count)));
      }),
      RUNS,
    );
    expect(t("en", "count.open", { count: 1 })).toBe("1 open");
    expect(t("es", "count.open", { count: 1 })).toBe("1 abierto");
    expect(t("es", "count.open", { count: 3 })).toBe("3 abiertos");
  });

  it("names the key and the parameter when one is missing", () => {
    expect(() => t("en", "fresh.snapshot")).toThrow('t("fresh.snapshot"): missing parameter "date"');
    expect(() => t("en", "count.open", {})).toThrow("numeric \"count\"");
  });

  it("fills the fixed texts without parameters", () => {
    expect(t("en", "empty.none")).toBe(en["empty.none"]);
    expect(t("en", "fresh.snapshot", { date: "Nov 22, 2026" })).toBe("Snapshot from Nov 22, 2026");
  });
});
