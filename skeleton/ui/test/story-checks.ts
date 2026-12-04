/**
 * Checks that run in the browser after every story test (see stories-setup.ts).
 *   DS2: every colour a story paints is a token colour of the active theme.
 *   Requirement 6.7: in the Spanish projects, no English catalogue text is on the page.
 * The colour parsing is pure and has unit tests in Node (story-checks.test.ts). The page walkers need a real browser.
 */
import { en } from "../src/messages/en";
import { es } from "../src/messages/es";
import type { Message, MessageKey } from "../src/messages/keys";

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const FN = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/;
const SRGB = /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/;

function alphaOf(text: string | undefined): number {
  if (text === undefined) return 1;
  return text.endsWith("%") ? Number.parseFloat(text) / 100 : Number.parseFloat(text);
}

/** Reads one computed colour: `rgb()`, `rgba()` or `color(srgb ...)`. Returns undefined for anything else, such as `none`. */
export function parseColour(text: string): Rgba | undefined {
  const t = text.trim();
  const f = FN.exec(t);
  if (f) return { r: Number(f[1]), g: Number(f[2]), b: Number(f[3]), a: alphaOf(f[4]) };
  const s = SRGB.exec(t);
  if (s) return { r: Math.round(Number(s[1]) * 255), g: Math.round(Number(s[2]) * 255), b: Math.round(Number(s[3]) * 255), a: alphaOf(s[4]) };
  return undefined;
}

/** Every colour written in a computed value such as a shadow or a gradient. */
export function coloursIn(text: string): Rgba[] {
  const out: Rgba[] = [];
  for (const m of text.matchAll(/rgba?\([^)]*\)|color\(\s*srgb[^)]*\)/g)) {
    const c = parseColour(m[0]);
    if (c) out.push(c);
  }
  return out;
}

export function toHex({ r, g, b }: Rgba): string {
  const h = (n: number): string => Math.round(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/** A colour is allowed when it is fully transparent, a token of the theme, or (in a shadow) the shadow colour of search-shadow. */
export function isAllowedColour(c: Rgba, tokenHexes: ReadonlySet<string>, inShadow: boolean): boolean {
  if (c.a === 0) return true;
  if (inShadow && c.r === 15 && c.g === 33 && c.b === 24) return true;
  return c.a === 1 && tokenHexes.has(toHex(c));
}

const SKIP_TAGS = new Set(["STYLE", "SCRIPT", "TEMPLATE", "NOSCRIPT", "CANVAS", "HEAD", "META", "LINK", "TITLE"]);

/**
 * The story's root: the element, directly under body, that holds the decorator's main landmark. It is the harness's
 * wrapper, so only its descendants are checked. Overlays that React Aria portals to the body are found by
 * `overlayRoots` and checked as well (task 10).
 */
export function storyRoot(doc: Document): Element | undefined {
  const main = doc.querySelector("main");
  let node: Element | null = main;
  while (node?.parentElement && node.parentElement !== doc.body) node = node.parentElement;
  return node ?? undefined;
}

/**
 * The overlays a story has open: React Aria portals each popover to the body, outside the story root, as an element
 * with a `data-trigger` attribute (the component that opened it, such as "ComboBox" or "Select"). An overlay is a
 * component's own element, so it is checked together with its descendants.
 */
export function overlayRoots(doc: Document): Element[] {
  const root = storyRoot(doc);
  const out: Element[] = [];
  for (const child of doc.body.children) {
    if (child === root) continue;
    if (child.matches("[data-trigger]")) out.push(child);
    else out.push(...child.querySelectorAll("[data-trigger]"));
  }
  return out;
}

/**
 * The elements to check: the descendants of the root, and the root itself when `includeRoot` is set (an overlay).
 * The story root is the test harness's own wrapper, so it is left out.
 */
function* elementsOf(root: Element, includeRoot = false): Generator<Element> {
  if (includeRoot) yield root;
  for (const el of root.querySelectorAll("*")) yield el;
}

/**
 * DS2: the problems, one line each, for colours that are not tokens of the active theme. Empty when the story is clean.
 * `includeRoot` checks the root element too, for an overlay.
 */
export function checkTokenColours(root: Element, tokenHexes: ReadonlySet<string>, includeRoot = false): string[] {
  const problems: string[] = [];
  const report = (el: Element, property: string, value: string): void => {
    const label = `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? `.${el.className.split(/\s+/)[0]}` : ""}`;
    problems.push(`${label}: ${property} is ${value}, which is not a token colour`);
  };
  // coloursIn reads a single colour, a shadow list or a gradient the same way, and finds nothing in "none".
  const test = (el: Element, property: string, value: string, inShadow = false): void => {
    for (const c of coloursIn(value)) if (!isAllowedColour(c, tokenHexes, inShadow)) report(el, property, value);
  };

  for (const el of elementsOf(root, includeRoot)) {
    if (SKIP_TAGS.has(el.tagName.toUpperCase())) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none") continue;

    test(el, "color", cs.color);
    test(el, "background-color", cs.backgroundColor);
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const width = Number.parseFloat(cs.getPropertyValue(`border-${side}-width`));
      if (width > 0 && cs.getPropertyValue(`border-${side}-style`) !== "none") test(el, `border-${side}-color`, cs.getPropertyValue(`border-${side}-color`));
    }
    if (cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0) test(el, "outline-color", cs.outlineColor);
    if (cs.textDecorationLine !== "none") test(el, "text-decoration-color", cs.textDecorationColor);
    if (el instanceof SVGElement) {
      if (cs.fill !== "none" && !cs.fill.startsWith("url(")) test(el, "fill", cs.fill);
      if (cs.stroke !== "none" && !cs.stroke.startsWith("url(")) test(el, "stroke", cs.stroke);
    }
    if (cs.boxShadow !== "none") test(el, "box-shadow", cs.boxShadow, true);
    if (cs.backgroundImage !== "none") test(el, "background-image", cs.backgroundImage)
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) test(el, "::placeholder color", getComputedStyle(el, "::placeholder").color);
  }
  return problems;
}

// ---- No English in the Spanish projects (requirement 6.7) ----

function templateToRegExp(template: string): RegExp {
  const escaped = template.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{[a-zA-Z][a-zA-Z0-9]*\\\}/g, ".+");
  return new RegExp(`^${escaped}$`);
}

function textsOf(message: Message): string[] {
  return typeof message === "string" ? [message] : Object.values(message);
}

/** English catalogue texts whose Spanish text differs, as patterns. A page text that matches one of them is English. */
export function englishOnlyPatterns(): Array<{ key: MessageKey; pattern: RegExp }> {
  const out: Array<{ key: MessageKey; pattern: RegExp }> = [];
  for (const key of Object.keys(en) as MessageKey[]) {
    const spanish = textsOf(es[key]).map(templateToRegExp);
    for (const text of textsOf(en[key])) {
      const pattern = templateToRegExp(text);
      // skip an English text that the Spanish catalogue also produces (names and units that are the same in both)
      if (spanish.some((s) => s.source === pattern.source)) continue;
      out.push({ key, pattern });
    }
  }
  return out;
}

/** The problems, one line each, for English catalogue text found on a Spanish page. Text inside lang="en" is allowed (requirement 6.8). */
export function checkSpanishText(root: Element, includeRoot = false): string[] {
  const patterns = englishOnlyPatterns();
  const problems: string[] = [];
  const isSpanish = (el: Element | null): boolean => (el?.closest("[lang]")?.getAttribute("lang") ?? "es").toLowerCase().startsWith("es");
  const test = (el: Element, where: string, raw: string | null): void => {
    const text = raw?.replace(/\s+/g, " ").trim();
    if (text === undefined || text === "" || !isSpanish(el)) return;
    const hit = patterns.find((p) => p.pattern.test(text));
    if (hit) problems.push(`${where} "${text}" is the English text of ${hit.key}`);
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (parent && !SKIP_TAGS.has(parent.tagName.toUpperCase())) test(parent, "text", n.textContent);
  }
  for (const el of elementsOf(root, includeRoot)) for (const attr of ["aria-label", "title", "alt"]) test(el, attr, el.getAttribute(attr));
  return problems;
}
