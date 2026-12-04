/**
 * Contrast pairs of design.md "Pair table", measured from tokens.css.
 * Used by test/contrast.test.ts and scripts/contrast-report.ts.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrastRatio } from "../src/logic/contrast";

export type Theme = "light" | "dark";

export interface Pair {
  id: string;
  fg: string;
  bg: string;
  where: string;
  min: number;
}

export interface NotRequired {
  fg: string;
  bg: string;
  why: string;
}

const P = (id: string, fg: string, bg: string, min: number, where: string): Pair => ({ id, fg, bg, min, where });

/** design.md "Pair table", P1 to P34. */
export const PAIRS: Pair[] = [
  P("P1", "text", "ground", 4.5, "Text on the page"),
  P("P2", "text", "card", 4.5, "Text in cards"),
  P("P3", "text", "inset", 4.5, "City picker text, chevron"),
  P("P4", "text", "input-bg", 4.5, "Typed text"),
  P("P5", "text", "ground-dot", 4.5, "Text over a dot of the grid"),
  P("P6", "text-muted", "ground", 4.5, "Intro, footer"),
  P("P7", "text-muted", "card", 4.5, "Secondary text in cards"),
  P("P8", "text-muted", "inset", 4.5, "Secondary text on inset"),
  P("P9", "text-muted", "input-bg", 4.5, "Placeholder"),
  P("P10", "text-muted", "ground-dot", 4.5, "Secondary text over a dot"),
  P("P11", "on-action", "action", 4.5, "Main button label and arrow"),
  P("P12", "link", "ground", 4.5, "Links on the page"),
  P("P13", "link", "card", 4.5, "Links and status icons in cards"),
  P("P14", "link", "ground-dot", 4.5, "Links over a dot"),
  P("P15", "link-hover", "ground", 4.5, "Hovered links"),
  P("P16", "link-hover", "card", 4.5, "Hovered links in cards"),
  P("P17", "on-accent", "accent", 4.5, "Logo icon, bubble numbers"),
  P("P18", "on-open", "open", 4.5, '"Open" pill'),
  P("P19", "on-closed", "closed", 4.5, '"Closed" pill'),
  P("P20", "on-ai-panel", "ai-panel", 4.5, "AI text"),
  P("P21", "on-ai-chip", "ai-chip", 4.5, "AI chips"),
  P("P22", "input-border", "card", 3, "Text input edge in the search card"),
  P("P23", "input-border", "input-bg", 3, "Text input edge, inner side"),
  P("P24", "focus", "ground", 3, "Focus ring on the page"),
  P("P25", "focus", "card", 3, "Focus ring in cards"),
  P("P26", "focus", "inset", 3, "Focus ring on inset"),
  P("P27", "focus", "ai-panel", 3, "Focus ring in the AI panel"),
  P("P28", "focus", "ground-dot", 3, "Focus ring over a dot"),
  P("P29", "action", "card", 3, "Chosen chip, main button edge"),
  P("P30", "outline", "card", 3, "Report building outline"),
  P("P31", "marker-ring", "outline-fill-card", 3, "Marker on the report outline"),
  P("P32", "marker-ring", "outline-fill", 3, "Marker on an outline on the page"),
  P("P33", "chart-bar", "card", 3, "Chart bars"),
  P("P34", "ai-icon", "ai-panel", 3, "AI label icon"),
];

/** design.md "Measured and reported, not required". */
export const NOT_REQUIRED: NotRequired[] = [
  { fg: "line", bg: "card", why: "Dividers are decoration. Each row is also separated by space and its own pill." },
  { fg: "inset", bg: "card", why: "The city picker is identified by its text and its chevron (P3)." },
  { fg: "closed", bg: "card", why: "A pill is not a control, and its word carries its meaning (P19)." },
  { fg: "open", bg: "card", why: "The same." },
  { fg: "ai-chip", bg: "ai-panel", why: "Chips are links identified by their text (P21)." },
  { fg: "accent", bg: "card", why: "Bubbles carry their number in text (P17). The logo is exempt as a logotype." },
  { fg: "marker", bg: "outline-fill-card", why: "The ring identifies the marker (P31), and the count is in text." },
  { fg: "outline-inner", bg: "outline-fill-card", why: "Floor and column lines are decoration." },
  { fg: "outline-far", bg: "ground", why: "The neighbouring buildings are decoration on the home screen." },
];

export type TokenMap = Record<string, string>;

/** Reads the colour tokens of one theme from tokens.css. Light is the `:root, [data-theme="light"]` block. */
export function readTokens(css: string, theme: Theme): TokenMap {
  const selector = theme === "light" ? /:root\s*,\s*\[data-theme="light"\]\s*\{([^}]*)\}/ : /\[data-theme="dark"\]\s*\{([^}]*)\}/;
  const block = selector.exec(css)?.[1];
  if (block === undefined) throw new Error(`tokens.css has no block for the ${theme} theme`);
  const out: TokenMap = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) out[m[1] as string] = (m[2] as string).toUpperCase();
  return out;
}

export function readTokensFile(root: string): { light: TokenMap; dark: TokenMap } {
  const css = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
  return { light: readTokens(css, "light"), dark: readTokens(css, "dark") };
}

export interface Measured {
  id: string;
  fg: string;
  bg: string;
  where: string;
  min: number;
  dark: number;
  light: number;
}

function need(tokens: TokenMap, name: string, theme: Theme): string {
  const v = tokens[name];
  if (v === undefined) throw new Error(`tokens.css has no --${name} in the ${theme} theme`);
  return v;
}

export function measure(tokens: { light: TokenMap; dark: TokenMap }): Measured[] {
  return PAIRS.map((p) => ({
    ...p,
    dark: contrastRatio(need(tokens.dark, p.fg, "dark"), need(tokens.dark, p.bg, "dark")),
    light: contrastRatio(need(tokens.light, p.fg, "light"), need(tokens.light, p.bg, "light")),
  }));
}

export function measureNotRequired(tokens: { light: TokenMap; dark: TokenMap }): Array<NotRequired & { dark: number; light: number }> {
  return NOT_REQUIRED.map((p) => ({
    ...p,
    dark: contrastRatio(need(tokens.dark, p.fg, "dark"), need(tokens.dark, p.bg, "dark")),
    light: contrastRatio(need(tokens.light, p.fg, "light"), need(tokens.light, p.bg, "light")),
  }));
}

const two = (n: number): string => n.toFixed(2);

/** The markdown between the contrast-table markers of docs/reports/accessibility.md. */
export function contrastTableMarkdown(tokens: { light: TokenMap; dark: TokenMap }): string {
  const required = measure(tokens)
    .map((m) => `| ${m.id} | \`${m.fg}\` | \`${m.bg}\` | ${m.where} | ${m.min} | ${two(m.dark)} | ${two(m.light)} |`)
    .join("\n");
  const notRequired = measureNotRequired(tokens)
    .map((m) => `| \`${m.fg}\` | \`${m.bg}\` | ${two(m.dark)} | ${two(m.light)} | ${m.why} |`)
    .join("\n");
  return [
    "### Required pairs",
    "",
    "| # | Foreground | Background | Where | Minimum | Dark | Light |",
    "|---|---|---|---|---|---|---|",
    required,
    "",
    "### Measured and reported, not required",
    "",
    "| Foreground | Background | Dark | Light | Why not required |",
    "|---|---|---|---|---|",
    notRequired,
  ].join("\n");
}

export const TABLE_START = "<!-- contrast-table:start -->";
export const TABLE_END = "<!-- contrast-table:end -->";

/** Text between the markers, trimmed. */
export function tableInReport(report: string): string {
  const s = report.indexOf(TABLE_START);
  const e = report.indexOf(TABLE_END);
  if (s < 0 || e < s) throw new Error("the report has no contrast-table markers");
  return report.slice(s + TABLE_START.length, e).trim();
}

// ---- Colour adjustment (design.md "Adjustment rule") ----

export interface Hsl { h: number; s: number; l: number }

export function hexToHsl(hex: string): Hsl {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h, s, l };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const hue = (p: number, q: number, t0: number): number => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue(p, q, h + 1 / 3);
    g = hue(p, q, h);
    b = hue(p, q, h - 1 / 3);
  }
  const to = (x: number): string => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

/** The colour `steps` steps of 0.1 percentage point of HSL lightness away from `hex`, rounded to 8-bit sRGB. */
export function stepLightness(hex: string, steps: number): string {
  const hsl = hexToHsl(hex);
  return hslToHex({ ...hsl, l: Math.min(1, Math.max(0, hsl.l + steps * 0.001)) });
}

/**
 * The smallest step that passes every given background at `minimum`, moving lightness `direction` (+1 lighter, -1 darker).
 * Returns the colour and the step count. Throws if none passes within 1000 steps.
 */
export function smallestPassingStep(original: string, backgrounds: string[], minimum: number, direction: 1 | -1): { value: string; steps: number } {
  for (let steps = 0; steps <= 1000; steps += 1) {
    const value = stepLightness(original, direction * steps);
    if (backgrounds.every((bg) => contrastRatio(value, bg) >= minimum)) return { value, steps };
  }
  throw new Error(`no lightness step of ${original} reaches ${minimum}:1 against ${backgrounds.join(", ")}`);
}
