/**
 * Property DS6 (task 9.2; requirements 7.2 to 7.6): for any n from 0 to 10 000 and either surface, the report drawing
 * has exactly min(n, 8) markers, each centred in a different cell inside the building, in the fixed order; the same n
 * gives identical markup; the text alternative states n, and 8 when n is above 8; the home drawing is aria-hidden.
 */
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BuildingOutline } from "../src/components/building-outline";
import { HOME_OUTLINE, MARKER_ORDER, MAX_MARKERS, REPORT_OUTLINE, cellCentre } from "../src/logic/outline-layout";
import { LOCALES, type Locale } from "../src/messages/keys";
import { UiProvider } from "../src/provider";

const RUNS = { numRuns: 300 };
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

function render(locale: Locale, node: React.ReactNode): string {
  return renderToStaticMarkup(
    <UiProvider locale={locale} now={fixedNow}>
      {node}
    </UiProvider>,
  );
}

/** The centres of the drawn markers, in document order: each marker is a group of a ring and a dot at the same centre. */
function markersOf(html: string): Array<{ cx: number; cy: number; ring: number; dot: number }> {
  const out: Array<{ cx: number; cy: number; ring: number; dot: number }> = [];
  for (const g of html.matchAll(/<g data-marker="">(.*?)<\/g>/g)) {
    const circles = [...(g[1] as string).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => ({
      cx: Number(m[1]),
      cy: Number(m[2]),
      r: Number(m[3]),
    }));
    expect(circles).toHaveLength(2);
    const [ring, dot] = circles as [{ cx: number; cy: number; r: number }, { cx: number; cy: number; r: number }];
    expect(dot.cx).toBe(ring.cx);
    expect(dot.cy).toBe(ring.cy);
    out.push({ cx: ring.cx, cy: ring.cy, ring: ring.r, dot: dot.r });
  }
  return out;
}

function labelOf(html: string): string {
  const m = /<svg [^>]*aria-label="([^"]*)"/.exec(html);
  return (m?.[1] ?? "").replace(/&#x27;/g, "'");
}

const nArb = fc.integer({ min: 0, max: 10_000 });
const surfaceArb = fc.constantFrom("page" as const, "card" as const);
const localeArb = fc.constantFrom(...LOCALES);

describe("DS6: the building outline", () => {
  it("the fixed order covers the eight cells once each, and starts with the reference's three markers", () => {
    const cells = MARKER_ORDER.map(([c, f]) => `${c},${f}`);
    expect(new Set(cells).size).toBe(MAX_MARKERS);
    expect(MARKER_ORDER.slice(0, 3).map(([c, f]) => cellCentre(c, f))).toEqual([
      { cx: 31, cy: 54 },
      { cx: 73, cy: 86 },
      { cx: 31, cy: 118 },
    ]);
  });

  it("draws exactly min(n, 8) markers, centred in different cells inside the building, in the fixed order", () => {
    fc.assert(
      fc.property(nArb, surfaceArb, localeArb, (n, surface, locale) => {
        const markers = markersOf(render(locale, <BuildingOutline variant="report" openCount={n} surface={surface} />));
        expect(markers).toHaveLength(Math.min(n, MAX_MARKERS));
        const expected = MARKER_ORDER.slice(0, markers.length).map(([c, f]) => cellCentre(c, f));
        expect(markers.map(({ cx, cy }) => ({ cx, cy }))).toEqual(expected);
        expect(new Set(markers.map((m) => `${m.cx},${m.cy}`)).size).toBe(markers.length);
        const b = REPORT_OUTLINE.building;
        for (const m of markers) {
          expect(m.ring).toBe(REPORT_OUTLINE.ringRadius);
          expect(m.dot).toBe(REPORT_OUTLINE.dotRadius);
          // the whole ring, stroke included, stays inside the building
          const reach = m.ring + 0.75;
          expect(m.cx - reach).toBeGreaterThan(b.x);
          expect(m.cx + reach).toBeLessThan(b.x + b.width);
          expect(m.cy - reach).toBeGreaterThan(b.y);
          expect(m.cy + reach).toBeLessThan(b.y + b.height);
        }
      }),
      RUNS,
    );
  });

  it("gives identical markup for the same n, surface and locale", () => {
    fc.assert(
      fc.property(nArb, surfaceArb, localeArb, (n, surface, locale) => {
        const a = render(locale, <BuildingOutline variant="report" openCount={n} surface={surface} />);
        const b = render(locale, <BuildingOutline variant="report" openCount={n} surface={surface} />);
        expect(a).toBe(b);
      }),
      RUNS,
    );
  });

  it("states n in the text alternative, and that 8 are marked when n is above 8", () => {
    fc.assert(
      fc.property(nArb, surfaceArb, localeArb, (n, surface, locale) => {
        const html = render(locale, <BuildingOutline variant="report" openCount={n} surface={surface} />);
        expect(html).toMatch(/^<svg [^>]*role="img"/);
        expect(html).not.toContain("aria-hidden");
        const label = labelOf(html);
        const number = (v: number): string => new Intl.NumberFormat(locale === "es" ? "es-US" : "en-US").format(v);
        if (n === 0) expect(label).not.toMatch(/\d/);
        else expect(label).toContain(number(n));
        if (n > MAX_MARKERS) expect(label).toContain(`${number(MAX_MARKERS)} `);
        else expect(label.match(/\d[\d,.]*/g) ?? []).toEqual(n === 0 ? [] : [number(n)]);
      }),
      RUNS,
    );
  });

  it("fills the main building with outline-fill on the page and outline-fill-card on a card", () => {
    fc.assert(
      fc.property(nArb, surfaceArb, (n, surface) => {
        const html = render("en", <BuildingOutline variant="report" openCount={n} surface={surface} />);
        const building = /<rect [^>]*>/.exec(html)?.[0] ?? "";
        expect(building).toContain(surface === "card" ? "fill-outline-fill-card" : "fill-outline-fill ");
      }),
      RUNS,
    );
  });

  it("treats counts that are not whole numbers at least 0 as safe values, and never throws", () => {
    fc.assert(
      fc.property(fc.oneof(fc.double(), fc.integer({ min: -1_000, max: -1 })), (n) => {
        const markers = markersOf(render("en", <BuildingOutline variant="report" openCount={n} surface="card" />));
        const safe = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
        expect(markers).toHaveLength(Math.min(safe, MAX_MARKERS));
      }),
      RUNS,
    );
  });

  it("hides the home drawing from screen readers, with the reference's three markers and no text alternative", () => {
    for (const locale of LOCALES) {
      const html = render(locale, <BuildingOutline variant="home" />);
      expect(html).toMatch(/^<svg [^>]*aria-hidden="true"/);
      expect(html).not.toContain("role=");
      expect(html).not.toContain("aria-label");
      expect(markersOf(html).map(({ cx, cy }) => ({ cx, cy }))).toEqual([...HOME_OUTLINE.markers]);
    }
  });
});
