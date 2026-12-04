/**
 * Task 8.1: the icon set (requirements 5.5, 5.6, 5.7; design.md "Icons").
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DESIGNED_ICONS, ICONS, Icon, NEW_ICONS, type IconName } from "../src/icons";

const referenceDir = join(import.meta.dirname, "..", "..", "..", "docs", "design-reference");
const referenceHtml = ["home-light.html", "home-dark.html", "report-light.html", "report-dark.html"]
  .map((f) => readFileSync(join(referenceDir, f), "utf8"))
  .join("\n");

/** design.md "Icons": 2 for house, map pin, chevron down, share, speech bubble; 2.25 for the arrows and the circled check. */
const DESIGNED_STROKES: Record<string, number> = {
  house: 2,
  "map-pin": 2,
  "chevron-down": 2,
  share: 2,
  speech: 2,
  "arrow-right": 2.25,
  "arrow-left": 2.25,
  "circled-check": 2.25,
  "arrow-up-right": 2.25,
};

const names = Object.keys(ICONS) as IconName[];

describe("icons", () => {
  it("has the nine designed icons and the ten new icons of N24, and nothing else", () => {
    expect([...DESIGNED_ICONS].sort()).toEqual(Object.keys(DESIGNED_STROKES).sort());
    expect([...names].sort()).toEqual([...DESIGNED_ICONS, ...NEW_ICONS].sort());
  });

  for (const name of DESIGNED_ICONS) {
    it(`${name} copies its paths from the reference HTML, with the stroke width of design.md`, () => {
      expect(ICONS[name].stroke).toBe(DESIGNED_STROKES[name]);
      for (const shape of ICONS[name].shapes) {
        if ("path" in shape) expect(referenceHtml).toContain(`d="${shape.path}"`);
        if ("circle" in shape) expect(referenceHtml).toContain(`<circle cx="${shape.circle.cx}" cy="${shape.circle.cy}" r="${shape.circle.r}">`);
      }
    });
  }

  for (const name of names) {
    it(`${name}: 24 by 24 grid, no fill, currentColor stroke, round caps and joins, hidden from screen readers`, () => {
      const html = renderToStaticMarkup(<Icon name={name} size={20} />);
      expect(html).toMatch(/^<svg [^>]*viewBox="0 0 24 24"/);
      expect(html).toContain('width="20" height="20"');
      expect(html).toContain('fill="none"');
      expect(html).toContain('stroke="currentColor"');
      expect(html).toContain(`stroke-width="${ICONS[name].stroke}"`);
      expect(html).toContain('stroke-linecap="round"');
      expect(html).toContain('stroke-linejoin="round"');
      expect(html).toContain('aria-hidden="true"');
      expect(html).not.toContain("role=");
      // no shape sets its own fill or stroke, so every icon takes the colour of its text
      expect(html.replace(/^<svg [^>]*>/, "")).not.toMatch(/fill=|stroke=/);
    });
  }

  it("is named and shown to screen readers only when a label is given", () => {
    const html = renderToStaticMarkup(<Icon name="share" label="Share this report" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Share this report"');
    expect(html).not.toContain("aria-hidden");
    expect(renderToStaticMarkup(<Icon name="share" label="" />)).toContain('aria-hidden="true"');
  });

  it("uses no emoji", () => {
    const source = readFileSync(join(import.meta.dirname, "..", "src", "icons.tsx"), "utf8");
    expect(source).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
