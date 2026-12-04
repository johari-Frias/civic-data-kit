/**
 * Property DS7, the status pill part (task 8.4; requirement 8.2): for any status, count, size and locale, a status
 * pill's text contains that locale's word for the status, and open, closed and other give different words, so a
 * status is never told by colour alone. Task 12.4 adds the severity tag part (requirements 11.1 and 11.4), and task
 * 14.3 the chosen filter chip part (requirement 14.6).
 */
import { RECORD_KINDS, SEVERITIES, STATUSES, type CivicRecord, type Severity, type Status } from "@civic-data-kit/core";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordFilters } from "../src/components/record-filters";
import { SEVERITY_WORD, SeverityTag } from "../src/components/severity-tag";
import { StatusPill } from "../src/components/status-pill";
import { ThemeSwitch } from "../src/components/theme-switch";
import { ICONS } from "../src/icons";
import type { FilterValue } from "../src/logic/filters";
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

// ---- Task 12.4: the severity tag part (requirements 11.1 and 11.4) ----

const severityArb = fc.constantFrom(...SEVERITIES);
/** City labels as a city might publish them: letters, digits, spaces and a little punctuation. */
const labelArb = fc.option(fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 .\-/]{0,30}$/), { nil: undefined });

function renderTag(locale: Locale, severity: Severity, cityLabel: string | undefined): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      <SeverityTag severity={severity} cityLabel={cityLabel} />
    </UiProvider>,
  );
}

describe("DS7: severity tags carry their word", () => {
  it("the words for the levels differ in each locale, and none contains another", () => {
    for (const locale of LOCALES) {
      const words = SEVERITIES.map((s) => t(locale, SEVERITY_WORD[s]).toLocaleLowerCase(locale));
      expect(new Set(words).size).toBe(SEVERITIES.length);
      for (const a of words) for (const b of words) if (a !== b) expect(a.includes(b), `${a} contains ${b}`).toBe(false);
    }
  });

  it("for any severity, city label and locale, the tag holds the level's word and the label unchanged, or nothing for unknown with no label", () => {
    fc.assert(
      fc.property(localeArb, severityArb, labelArb, (locale, severity, label) => {
        const html = renderTag(locale, severity, label);
        if (severity === "unknown" && label === undefined) {
          expect(html).toBe("");
          return;
        }
        const text = textOf(html);
        if (severity !== "unknown") expect(text).toContain(t(locale, SEVERITY_WORD[severity]));
        // N1: an unknown level with a city label shows the city's label alone
        else expect(text).not.toContain(t(locale, "severity.unknown"));
        if (label !== undefined) expect(text).toContain(t(locale, "severity.cityLabel", { label }));
        else expect(text).not.toContain(t(locale, "severity.cityLabel", { label: "" }).trim());
      }),
      RUNS,
    );
  });

  it("looks the same for every level: only the word differs, never the classes", () => {
    fc.assert(
      fc.property(localeArb, labelArb, (locale, label) => {
        const shapes = SEVERITIES.filter((s) => s !== "unknown").map((s) =>
          renderTag(locale, s, label).replace(/>[^<]*</g, "><").replace(/>[^<]*$/, ">"),
        );
        expect(new Set(shapes).size).toBe(1);
      }),
      RUNS,
    );
  });
});

// ---- Task 14.3: the chosen chip part (requirement 14.6) ----

const CHECK_PATH = ICONS.check.shapes[0].path;
const chipRecordsArb = fc
  .array(fc.record({ status: statusArb, kind: fc.constantFrom(...RECORD_KINDS), severity: severityArb }), { minLength: 2, maxLength: 20 })
  .map((items) =>
    items.map(
      (it, i): CivicRecord => ({
        id: `testcity:ds:${i}`,
        city: "testcity",
        datasetKey: "ds",
        placeId: "testcity:place:1",
        eventDate: "2026-10-21",
        sourceUrl: `https://data.example.org/r/${i}`,
        loadedAt: "2026-11-21T06:00:00Z",
        ...it,
      }),
    ),
  );
const filterValueArb: fc.Arbitrary<FilterValue> = fc.record({
  status: fc.constantFrom("all" as const, ...STATUSES),
  kind: fc.constantFrom("all" as const, ...RECORD_KINDS),
  severity: fc.constantFrom("all" as const, ...SEVERITIES),
});

/** The radio buttons of a rendered toggle or radio group: whether each is chosen, its inner markup and its text. */
function chipsOf(html: string, tag: "button" | "label"): Array<{ chosen: boolean; inner: string; text: string }> {
  const re = tag === "button" ? /<button [^>]*aria-checked="(true|false)"[^>]*>(.*?)<\/button>/g : /<label [^>]*>(.*?)<\/label>/g;
  return [...html.matchAll(re)].map((m) => {
    const inner = (tag === "button" ? m[2] : m[1]) as string;
    const chosen = tag === "button" ? m[1] === "true" : /<input [^>]*checked=""/.test(inner);
    return { chosen, inner, text: textOf(inner).trim() };
  });
}

describe("DS7: chosen chips carry the check icon and their word", () => {
  it("for any records, filter value and locale, exactly the chosen filter chips show the check icon, and every chip shows its word", () => {
    fc.assert(
      fc.property(localeArb, chipRecordsArb, filterValueArb, (locale, records, value) => {
        const html = renderToStaticMarkup(
          <UiProvider locale={locale} now={fixedNow}>
            <RecordFilters records={records} value={value} onChange={() => undefined} />
          </UiProvider>,
        );
        for (const chip of chipsOf(html, "button")) {
          expect(chip.inner.includes(CHECK_PATH), chip.text).toBe(chip.chosen);
          expect(chip.text).toMatch(/\p{L}/u);
        }
        // one chosen chip per group shown
        const groups = (html.match(/data-filter="/g) ?? []).length;
        expect(chipsOf(html, "button").filter((c) => c.chosen)).toHaveLength(groups);
      }),
      RUNS,
    );
  }, 60_000);

  it("the theme switch's chosen chip shows the check icon and its word", () => {
    for (const locale of LOCALES) {
      const html = renderToStaticMarkup(
        <UiProvider locale={locale} now={fixedNow}>
          <ThemeSwitch />
        </UiProvider>,
      );
      const chips = chipsOf(html, "label");
      expect(chips).toHaveLength(3);
      for (const chip of chips) expect(chip.inner.includes(CHECK_PATH)).toBe(chip.chosen);
      const chosen = chips.filter((c) => c.chosen);
      expect(chosen).toHaveLength(1);
      expect(chosen[0]?.text).toBe(t(locale, "theme.device"));
    }
  });
});