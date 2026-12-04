/**
 * Property DS7, the status pill part (task 8.4; requirement 8.2): for any status, count, size and locale, a status
 * pill's text contains that locale's word for the status, and open, closed and other give different words, so a
 * status is never told by colour alone. The severity tag and chosen-chip parts join in tasks 12.4 and 14.3.
 */
import { STATUSES, type Status } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatusPill } from "../src/components/status-pill";
import { t } from "../src/messages/format";
import { LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";

const RUNS = { numRuns: 300 };
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

/** The text a reader sees: the markup without its tags, with entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
}

function renderPill(locale: Locale, status: Status, count: number | undefined, size: "large" | "small"): string {
  return textOf(
    renderToStaticMarkup(
      <UiProvider locale={locale} now={fixedNow}>
        <StatusPill status={status} count={count} size={size} />
      </UiProvider>,
    ),
  );
}

/** The word that names a status in a locale, lower-cased, as the pill's text must contain it. */
function wordOf(locale: Locale, status: Status): string {
  const key = status === "open" ? "status.open" : status === "closed" ? "status.closed" : "status.other";
  return t(locale, key).toLocaleLowerCase(locale);
}

const statusArb = fc.constantFrom(...STATUSES);
const localeArb = fc.constantFrom(...LOCALES);
const sizeArb = fc.constantFrom("large" as const, "small" as const);
const countArb = fc.option(fc.integer({ min: 0, max: 1_000_000 }), { nil: undefined });

describe("DS7: status pills carry their word", () => {
  it("the words for open, closed and other differ in each locale, and none contains another", () => {
    for (const locale of LOCALES) {
      const words = STATUSES.map((s) => wordOf(locale, s));
      expect(new Set(words).size).toBe(STATUSES.length);
      for (const a of words) for (const b of words) if (a !== b) expect(a.includes(b), `${a} contains ${b}`).toBe(false);
    }
  });

  it("for any status, count, size and locale, the text holds the status word and no other status's word", () => {
    fc.assert(
      fc.property(localeArb, statusArb, countArb, sizeArb, (locale, status, count, size) => {
        const text = renderPill(locale, status, count, size).toLocaleLowerCase(locale);
        expect(text).toContain(wordOf(locale, status));
        for (const other of STATUSES) if (other !== status) expect(text).not.toContain(wordOf(locale, other));
      }),
      RUNS,
    );
  });

  it("for any count, the text holds the count, written as the locale writes numbers", () => {
    fc.assert(
      fc.property(localeArb, statusArb, fc.integer({ min: 0, max: 1_000_000 }), sizeArb, (locale, status, count, size) => {
        const text = renderPill(locale, status, count, size);
        expect(text).toContain(new Intl.NumberFormat(locale === "es" ? "es-US" : "en-US").format(count));
      }),
      RUNS,
    );
  });

  it("for the same status, count and locale, the large and small pills say the same thing", () => {
    fc.assert(
      fc.property(localeArb, statusArb, countArb, (locale, status, count) => {
        expect(renderPill(locale, status, count, "large")).toBe(renderPill(locale, status, count, "small"));
      }),
      RUNS,
    );
  });
});
