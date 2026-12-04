/**
 * Checks of the built screens in the end-to-end journeys (kit-ui design.md "End-to-end tests": Accessibility and The
 * look):
 *
 * - `axeViolations` and `expectAccessible`: axe with the design-system tags (design-system requirement 26.2), no rule
 *   disabled (requirement 23.7).
 * - `measureLayout`: the designed sizes of docs/design.md section 5, measured in the DOM (requirement 30.3).
 * - `shootScreen` and `writeSideBySide`: a screenshot at 390 by 844 CSS pixels written beside its reference image in
 *   `docs/reports/screens/<app>/index.html` (requirement 30.2).
 */
import AxeBuilder from "@axe-core/playwright";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import type { App } from "@civic-data-kit/core";

/** The axe rule tags of design-system requirement 26.2. */
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] as const;

/**
 * Writes every `aria-labelledby` attribute again with its own value, which changes nothing on the page. In Playwright
 * 1.65's Firefox, a page crashes ("Page crashed") when `ariaLabelledByElements` is read both by Playwright's injected
 * script and by axe in the page (Playwright issue 43967, Mozilla bug 2090055); writing the attribute again clears what
 * Firefox kept from the earlier read. Seen on 4 Dec 2026 on the React Aria city picker, on the deployed build too.
 */
async function refreshLabelledBy(page: Page): Promise<void> {
  if (page.context().browser()?.browserType().name() !== "firefox") return;
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("[aria-labelledby]")) el.setAttribute("aria-labelledby", el.getAttribute("aria-labelledby") ?? "");
  });
}

/** Each axe violation on the page, as "rule: help (selectors)". */
export async function axeViolations(page: Page): Promise<string[]> {
  await refreshLabelledBy(page);
  const results = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  await refreshLabelledBy(page);
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`);
}

/** Fails the test on any axe violation. */
export async function expectAccessible(page: Page): Promise<void> {
  expect(await axeViolations(page), `axe violations on ${page.url()}`).toEqual([]);
}

/** The screen kinds of docs/design.md section 5: Home spacing, and report spacing for every other screen. */
export type ScreenKind = "home" | "screen";

/** What `measureLayout` checks, from docs/design.md section 5. */
export const DESIGNED = {
  column: 390,
  padding: { home: { top: 20, right: 20, bottom: 20, left: 20 }, screen: { top: 12, right: 20, bottom: 32, left: 20 } },
  gap: { home: 16, screen: 14 },
  cardRadius: 24,
  cardPadding: { min: 16, max: 20 },
  /** A card holding a list of rows, each row with its own padding: 6 px top and bottom, 16 px sides (docs/design-reference/report-*.html, the record list). */
  listCardPadding: [6, 16, 6, 16],
  iconButton: 44,
  mainButton: 56,
  input: 52,
  cityPicker: 48,
} as const;

interface Measured {
  column?: { width: number; left: number; right: number; padding: [number, number, number, number]; gap: number };
  cards: Array<{ radius: number[]; padding: number[] }>;
  iconButtons: Array<{ width: number; height: number; label: string }>;
  mainButtons: number[];
  inputs: number[];
  cityPickers: number[];
}

/**
 * The differences between the page and the designed sizes, as sentences; an empty list when the page matches.
 * The column is the parent of `main`; cards are the elements with the card radius class; icon buttons are the labelled
 * links and buttons of the top bar; the main button, the text input and the city picker are those of the search form.
 */
export async function measureLayout(page: Page, kind: ScreenKind): Promise<string[]> {
  const m = await page.evaluate((): Measured => {
    const px = (v: string): number => Number.parseFloat(v) || 0;
    const main = document.querySelector("main");
    const col = main?.parentElement ?? undefined;
    const out: Measured = { cards: [], iconButtons: [], mainButtons: [], inputs: [], cityPickers: [] };
    if (col !== undefined) {
      const r = col.getBoundingClientRect();
      const s = getComputedStyle(col);
      out.column = { width: r.width, left: r.left, right: document.documentElement.clientWidth - r.right, padding: [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)], gap: px(s.rowGap) };
    }
    for (const el of document.querySelectorAll<HTMLElement>(".rounded-card")) {
      const s = getComputedStyle(el);
      out.cards.push({ radius: [px(s.borderTopLeftRadius), px(s.borderTopRightRadius), px(s.borderBottomRightRadius), px(s.borderBottomLeftRadius)], padding: [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)] });
    }
    for (const el of document.querySelectorAll<HTMLElement>("header a[aria-label], header button[aria-label]")) {
      const r = el.getBoundingClientRect();
      out.iconButtons.push({ width: r.width, height: r.height, label: el.getAttribute("aria-label") ?? "" });
    }
    const form = document.querySelector('form[role="search"]');
    if (form !== null) {
      for (const el of form.querySelectorAll<HTMLElement>('button[type="submit"]')) out.mainButtons.push(el.getBoundingClientRect().height);
      for (const el of form.querySelectorAll<HTMLElement>('input:not([type="hidden"])')) out.inputs.push(el.getBoundingClientRect().height);
      for (const el of form.querySelectorAll<HTMLElement>('button[aria-haspopup="listbox"]')) out.cityPickers.push(el.getBoundingClientRect().height);
    }
    return out;
  });
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.5;
  const problems: string[] = [];
  if (m.column === undefined) problems.push("the page has no main element inside the page column");
  else {
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    const expected = Math.min(DESIGNED.column, width);
    if (!near(m.column.width, expected)) problems.push(`the page column is ${m.column.width} px wide, not ${expected} px`);
    if (!near(m.column.left, m.column.right)) problems.push(`the page column is not centred: ${m.column.left} px on the left, ${m.column.right} px on the right`);
    const p = DESIGNED.padding[kind];
    const [top, right, bottom, left] = m.column.padding;
    if (!near(top, p.top) || !near(right, p.right) || !near(bottom, p.bottom) || !near(left, p.left)) problems.push(`the page padding is ${top} ${right} ${bottom} ${left} px, not ${p.top} ${p.right} ${p.bottom} ${p.left} px`);
    if (!near(m.column.gap, DESIGNED.gap[kind])) problems.push(`the gap between blocks is ${m.column.gap} px, not ${DESIGNED.gap[kind]} px`);
  }
  m.cards.forEach((c, i) => {
    if (!c.radius.every((r) => near(r, DESIGNED.cardRadius))) problems.push(`card ${i + 1} has corner radii ${c.radius.join(" ")} px, not ${DESIGNED.cardRadius} px`);
    const listCard = c.padding.every((p, j) => near(p, DESIGNED.listCardPadding[j] as number));
    if (!listCard && !c.padding.every((p) => p >= DESIGNED.cardPadding.min - 0.5 && p <= DESIGNED.cardPadding.max + 0.5)) problems.push(`card ${i + 1} has padding ${c.padding.join(" ")} px, outside ${DESIGNED.cardPadding.min} to ${DESIGNED.cardPadding.max} px`);
  });
  for (const b of m.iconButtons) if (!near(b.width, DESIGNED.iconButton) || !near(b.height, DESIGNED.iconButton)) problems.push(`the top-bar button "${b.label}" is ${b.width} by ${b.height} px, not ${DESIGNED.iconButton} px`);
  for (const h of m.mainButtons) if (!near(h, DESIGNED.mainButton)) problems.push(`the main button is ${h} px high, not ${DESIGNED.mainButton} px`);
  for (const h of m.inputs) if (!near(h, DESIGNED.input)) problems.push(`the text input is ${h} px high, not ${DESIGNED.input} px`);
  for (const h of m.cityPickers) if (!near(h, DESIGNED.cityPicker)) problems.push(`the city picker is ${h} px high, not ${DESIGNED.cityPicker} px`);
  return problems;
}

/** The repository root, from this file. */
const ROOT = join(import.meta.dirname, "..", "..", "..");

/** Where the side-by-side pages are written, from the repository root. */
export const SCREENS_DIR = "docs/reports/screens";

/** The reference images of docs/design-reference/, by screen name: only Lease Check's Home and report are designed. */
const REFERENCES: Partial<Record<App, Record<string, string>>> = { "lease-check": { home: "home", report: "report", "home-desktop": "home", "report-desktop": "report" } };

/** A screen shot at 1280 by 800 is named `<screen>-desktop` and shown wider, beside the same 390 px reference. */
const isDesktopShot = (name: string): boolean => name.endsWith("-desktop");

export type Theme = "light" | "dark";

const SHOT_RE = /^([a-z0-9]+(?:-[a-z0-9]+)*)-(light|dark)\.png$/;

/**
 * Takes a full-page screenshot of the page as it is, saves it as `docs/reports/screens/<app>/<name>-<theme>.png`
 * and rewrites that app's side-by-side page. The caller loads the page at 390 by 844 with the theme's colour scheme.
 */
export async function shootScreen(page: Page, shot: { app: App; name: string; theme: Theme }, root = ROOT): Promise<string> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(shot.name)) throw new Error(`the screen name ${JSON.stringify(shot.name)} must be lower-case words joined by hyphens`);
  const dir = join(root, ...SCREENS_DIR.split("/"), shot.app);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${shot.name}-${shot.theme}.png`);
  await page.screenshot({ path: file, fullPage: true });
  writeSideBySide(shot.app, root);
  return file;
}

const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * Writes `docs/reports/screens/<app>/index.html` from the screenshots in that folder: one row per screen and theme,
 * the built screen beside its reference image, or with a note where the screen has no approved design.
 */
export function writeSideBySide(app: App, root = ROOT): string {
  const dir = join(root, ...SCREENS_DIR.split("/"), app);
  mkdirSync(dir, { recursive: true });
  const shots = (existsSync(dir) ? readdirSync(dir) : [])
    .map((f) => SHOT_RE.exec(f))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ file: m[0], name: m[1] as string, theme: m[2] as Theme }))
    .sort((a, b) => (a.name === b.name ? (a.theme < b.theme ? 1 : -1) : a.name < b.name ? -1 : 1));
  const rows = shots.map(({ file, name, theme }) => {
    const reference = REFERENCES[app]?.[name];
    const refFile = reference === undefined ? undefined : `${reference}-${theme}.png`;
    const refCell =
      refFile !== undefined && existsSync(join(root, "docs", "design-reference", refFile))
        ? `<img src="../../../design-reference/${refFile}" alt="Reference design: ${escapeHtml(name)}, ${theme} theme" width="390">`
        : `<p>No approved design. This screen is listed for review in PLAN.md under "Needs you".</p>`;
    return `    <section>
      <h2>${escapeHtml(name)}, ${theme} theme</h2>
      <div class="pair">
        <figure><figcaption>Built</figcaption><img src="${file}" alt="Built screen: ${escapeHtml(name)}, ${theme} theme" width="${isDesktopShot(name) ? 640 : 390}"></figure>
        <figure><figcaption>Reference</figcaption>${refCell}</figure>
      </div>
    </section>`;
  });
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(app)}: built screens beside the reference designs</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 24px; }
      .pair { display: flex; gap: 24px; align-items: flex-start; flex-wrap: wrap; }
      figure { margin: 0; }
      figcaption { font-weight: 700; margin-bottom: 8px; }
      img { border: 1px solid #ccc; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(app)}: built screens beside the reference designs</h1>
    <p>Each screen is shot at 390 by 844 CSS pixels at device scale factor 2 by <code>pnpm test:e2e</code> (kit-ui requirement 30.2); a screen whose name ends in "-desktop" is shot at 1280 by 800 and shown at half its width. Built from recorded data with every feature switch off.</p>
${rows.join("\n")}
  </body>
</html>
`;
  const file = join(dir, "index.html");
  writeFileSync(file, html, "utf8");
  return file;
}
