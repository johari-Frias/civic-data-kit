/**
 * Task 2.2 (DS3): tokens.css equals docs/design.md section 3.1 value for value, apart from the C28 additions and the
 * recorded C29 adjustments, and its device-setting and print blocks equal the dark and light blocks.
 * Task 2.3 (DS1): no colour value outside tokens.css, and the palette resets are in place.
 * Task 2.6: the font licence files and no request to a font service.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { findRawColours } from "../scripts/colour-scan";
import { readTokens, type TokenMap } from "../scripts/contrast-lib";

const uiRoot = join(import.meta.dirname, "..");
const repoRoot = join(uiRoot, "..", "..");
const srcDir = join(uiRoot, "src");
const css = readFileSync(join(srcDir, "styles", "tokens.css"), "utf8");
const design = readFileSync(join(repoRoot, "docs", "design.md"), "utf8");

const C28 = ["outline-fill-card", "outline-ground", "focus", "search-shadow"];

function designTable(): Record<string, { dark: string; light: string; second?: string }> {
  const s = design.indexOf("### 3.1");
  const e = design.indexOf("### 3.2");
  const rows: Record<string, { dark: string; light: string; second?: string }> = {};
  for (const line of design.slice(s, e).split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    const name = /^`([a-z-]+)`$/.exec(cells[1] ?? "")?.[1];
    if (name === undefined) continue;
    const dark = /#[0-9A-F]{6}/i.exec(cells[3] ?? "")?.[0];
    const lightHex = [...(cells[4] ?? "").matchAll(/#[0-9A-F]{6}/gi)].map((m) => m[0]);
    if (dark === undefined || lightHex[0] === undefined) continue;
    const row: { dark: string; light: string; second?: string } = { dark: dark.toUpperCase(), light: lightHex[0].toUpperCase() };
    if (lightHex[1] !== undefined) row.second = lightHex[1].toUpperCase();
    rows[name] = row;
  }
  return rows;
}

function blockBody(re: RegExp): string {
  const m = re.exec(css);
  if (m?.[1] === undefined) throw new Error(`tokens.css: block not found: ${re}`);
  return m[1];
}
const colourEntries = (body: string): Array<[string, string]> => [...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1] as string, (m[2] as string).trim()]);

const adjustments = (JSON.parse(readFileSync(join(uiRoot, "token-adjustments.json"), "utf8")) as { adjustments: Array<{ token: string; theme: "light" | "dark"; original: string; adjusted: string }> }).adjustments;

describe("DS3: tokens.css equals docs/design.md section 3.1", () => {
  const table = designTable();
  const light: TokenMap = readTokens(css, "light");
  const dark: TokenMap = readTokens(css, "dark");

  it("reads the design table (31 tokens, plus the two values of outline-fill)", () => {
    expect(Object.keys(table).length).toBe(31);
    expect(table["outline-fill"]?.second).toBeDefined();
  });

  it("defines exactly the design tokens and the C28 tokens, in both themes", () => {
    const expected = [...Object.keys(table), ...C28.filter((t) => t !== "search-shadow")].sort();
    expect(Object.keys(light).sort()).toEqual(expected);
    expect(Object.keys(dark).sort()).toEqual(expected);
  });

  for (const [name, v] of Object.entries(designTable())) {
    for (const theme of ["dark", "light"] as const) {
      const adjusted = adjustments.find((a) => a.token === name && a.theme === theme);
      it(`${name} (${theme}) ${adjusted ? "is the recorded adjustment of the design value" : "equals the design value"}`, () => {
        const actual = (theme === "dark" ? dark : light)[name];
        if (adjusted) {
          expect(adjusted.original, "the recorded original is the design value").toBe(v[theme]);
          expect(actual).toBe(adjusted.adjusted);
        } else {
          expect(actual).toBe(v[theme]);
        }
      });
    }
  }

  it("outline-fill-card (light) is the design's second light value of outline-fill, and dark equals outline-fill", () => {
    expect(light["outline-fill-card"]).toBe(table["outline-fill"]?.second);
    expect(dark["outline-fill-card"]).toBe(dark["outline-fill"]);
  });

  it("focus has the values of link (C28)", () => {
    expect(light["focus"]).toBe(light["link"]);
    expect(dark["focus"]).toBe(dark["link"]);
  });

  it("the device-setting block equals the dark block, and the print block equals the light block", () => {
    const darkBlock = colourEntries(blockBody(/\[data-theme="dark"\]\s*\{([^}]*)\}/));
    const lightBlock = colourEntries(blockBody(/:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/));
    const device = colourEntries(blockBody(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/));
    const print = colourEntries(blockBody(/@media print\s*\{\s*:root,\s*\[data-theme\]\s*\{([^}]*)\}/));
    expect(device).toEqual(darkBlock);
    expect(print).toEqual(lightBlock);
    expect(darkBlock.length).toBeGreaterThan(30);
  });

  it("each block sets color-scheme, and the blocks come in the order light, dark, device, print", () => {
    const i = (re: RegExp): number => css.search(re);
    const order = [i(/:root,\s*\n\[data-theme="light"\]/), i(/^\[data-theme="dark"\]/m), i(/@media \(prefers-color-scheme: dark\)/), i(/@media print/)];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect((css.match(/color-scheme:\s*(light|dark);/g) ?? []).length).toBe(4);
  });
});

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full));
    else if (/\.(ts|tsx|css)$/.test(name) && name !== "tokens.css") out.push(full);
  }
  return out;
}

describe("DS1: no colour values outside tokens.css", () => {
  it("reports every kind of raw colour that is planted in a file", () => {
    const planted: Array<[string, string]> = [
      ["hex colour", "const c = '#FFAA00';"],
      ["hex colour", "x { color: #fa0; }"],
      ["rgb() colour", "x { color: rgb(1, 2, 3); }"],
      ["rgb() colour", "x { color: rgba(1, 2, 3, 0.5); }"],
      ["hsl() colour", "x { color: hsl(10 20% 30%); }"],
      ["Tailwind arbitrary colour", '<div className="bg-[#ff0000]" />'],
      ["Tailwind palette class", '<div className="text-red-500" />'],
      ["Tailwind palette class", '<div className="bg-white" />'],
      ["CSS colour keyword", "x { color: blue; }"],
      ["CSS colour keyword", "x { background-color: white; }"],
    ];
    for (const [kind, source] of planted) {
      expect(findRawColours(source).map((f) => f.kind), source).toContain(kind);
    }
  });

  it("accepts token utilities, var() references, transparent and anchors", () => {
    for (const source of ['<div className="bg-card text-text-muted border-input-border" />', "x { color: var(--text); }", "x { background: transparent; }", 'href="#main"', "a[href^=\"#\"]::after { content: ''; }"]) {
      expect(findRawColours(source), source).toEqual([]);
    }
  });

  const files = listSourceFiles(srcDir);
  it("scans at least one file", () => expect(files.length).toBeGreaterThan(0));
  for (const file of files) {
    it(`${relative(srcDir, file)} holds no colour value`, () => {
      expect(findRawColours(readFileSync(file, "utf8"))).toEqual([]);
    });
  }

  it("theme.css removes Tailwind's palette and shadows, and maps every token", () => {
    const theme = readFileSync(join(srcDir, "styles", "theme.css"), "utf8");
    expect(theme).toMatch(/--color-\*:\s*initial;/);
    expect(theme).toMatch(/--shadow-\*:\s*initial;/);
    expect(theme).toMatch(/@theme inline\s*\{/);
    const all = [...Object.keys(designTable()), ...C28.filter((t) => t !== "search-shadow")];
    for (const t of all) expect(theme, `--color-${t}`).toContain(`--color-${t}: var(--${t});`);
    expect(theme).toContain("--shadow-search: var(--search-shadow);");
  });
});

describe("Task 2.6: font licences and no font service", () => {
  const packages: Array<[string, string]> = [
    ["nunito-OFL.txt", "nunito"],
    ["dm-sans-OFL.txt", "dm-sans"],
    ["jetbrains-mono-OFL.txt", "jetbrains-mono"],
  ];
  for (const [file, pkg] of packages) {
    const ours = join(uiRoot, "licenses", file);
    const installed = join(repoRoot, "node_modules", ".pnpm", `@fontsource+${pkg}@5.3.0`, "node_modules", "@fontsource", pkg, "LICENSE");
    it(`${file} equals the installed package's LICENSE and names the SIL Open Font License, Version 1.1`, () => {
      const text = readFileSync(ours, "utf8");
      expect(text).toBe(readFileSync(installed, "utf8"));
      expect(text).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/i);
    });
  }

  it("fonts.ts imports exactly the six stylesheets of the design", () => {
    const imports = [...readFileSync(join(srcDir, "fonts.ts"), "utf8").matchAll(/^import "([^"]+)";/gm)].map((m) => m[1]);
    expect(imports).toEqual([
      "@fontsource/nunito/800.css",
      "@fontsource/dm-sans/400.css",
      "@fontsource/dm-sans/500.css",
      "@fontsource/dm-sans/700.css",
      "@fontsource/jetbrains-mono/400.css",
      "@fontsource/jetbrains-mono/500.css",
    ]);
  });

  it("no file in skeleton/ui names a font service", () => {
    const all: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === "storybook-static" || name === "licenses") continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx|css|json|html)$/.test(name) && full !== __filename_self) all.push(full);
      }
    };
    walk(uiRoot);
    for (const f of all) expect(readFileSync(f, "utf8"), relative(uiRoot, f)).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
  });
});

const __filename_self = join(import.meta.dirname, "task2-tokens.test.ts");
