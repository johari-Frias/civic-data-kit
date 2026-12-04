/**
 * Measures every pair of design.md "Pair table" from tokens.css, adjusts failing tokens by the design's
 * adjustment rule, and writes token-adjustments.json and docs/reports/accessibility.md.
 * Run: pnpm exec tsx skeleton/ui/scripts/contrast-report.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio } from "../src/logic/contrast";
import {
  PAIRS,
  TABLE_END,
  TABLE_START,
  contrastTableMarkdown,
  measure,
  readTokensFile,
  smallestPassingStep,
  type Theme,
  type TokenMap,
} from "./contrast-lib";

const uiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(uiRoot, "..", "..");
const tokensPath = join(uiRoot, "src", "styles", "tokens.css");
const adjustmentsPath = join(uiRoot, "token-adjustments.json");
const reportPath = join(repoRoot, "docs", "reports", "accessibility.md");

interface Adjustment {
  token: string;
  theme: Theme;
  original: string;
  adjusted: string;
  steps: number;
  against: string[];
  originalRatios: Record<string, number>;
  adjustedRatios: Record<string, number>;
  reason: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

// Originals: the values of docs/design.md section 3.2 (first run), or the recorded originals (later runs).
let previous: Adjustment[] = [];
if (existsSync(adjustmentsPath)) previous = (JSON.parse(readFileSync(adjustmentsPath, "utf8")) as { adjustments: Adjustment[] }).adjustments;
const originalOf = (token: string, theme: Theme, fromCss: string): string =>
  previous.find((a) => a.token === token && a.theme === theme)?.original ?? fromCss;

let css = readFileSync(tokensPath, "utf8");
const tokens = readTokensFile(uiRoot);

// Which tokens fail a required pair, in which theme, and against which backgrounds.
const failing = new Map<string, { token: string; theme: Theme; against: Set<string>; minimum: number }>();
for (const theme of ["dark", "light"] as const) {
  for (const p of PAIRS) {
    const set: TokenMap = tokens[theme];
    const original = originalOf(p.fg, theme, set[p.fg] as string);
    if (contrastRatio(original, set[p.bg] as string) < p.min) {
      const key = `${p.fg}|${theme}`;
      const entry = failing.get(key) ?? { token: p.fg, theme, against: new Set<string>(), minimum: p.min };
      entry.against.add(p.bg);
      failing.set(key, entry);
    }
  }
}

const adjustments: Adjustment[] = [];
for (const f of failing.values()) {
  const set = tokens[f.theme];
  const original = originalOf(f.token, f.theme, set[f.token] as string);
  // every required pair the token is in, so the adjusted value passes all of them
  const all = PAIRS.filter((p) => p.fg === f.token);
  const backgrounds = [...new Set(all.map((p) => set[p.bg] as string))];
  const minimum = Math.max(...all.map((p) => p.min));
  // away from the backgrounds: lighter on the dark theme, darker on the light theme
  const direction = f.theme === "dark" ? 1 : -1;
  const found = smallestPassingStep(original, backgrounds, minimum, direction);
  adjustments.push({
    token: f.token,
    theme: f.theme,
    original,
    adjusted: found.value,
    steps: found.steps,
    against: all.map((p) => p.bg),
    originalRatios: Object.fromEntries(all.map((p) => [p.bg, round2(contrastRatio(original, set[p.bg] as string))])),
    adjustedRatios: Object.fromEntries(all.map((p) => [p.bg, round2(contrastRatio(found.value, set[p.bg] as string))])),
    reason: `C29: the smallest HSL lightness step (0.1 percentage point) that reaches ${minimum}:1 against ${all.map((p) => p.bg).join(" and ")}`,
  });
  // write the adjusted value into every copy in tokens.css: the theme block and its device-setting or print copy
  css = css.replaceAll(`--${f.token}: ${original};`, `--${f.token}: ${found.value};`);
}
writeFileSync(tokensPath, css, "utf8");
adjustments.sort((a, b) => a.token.localeCompare(b.token) || a.theme.localeCompare(b.theme));
writeFileSync(adjustmentsPath, `${JSON.stringify({ adjustments }, null, 2)}\n`, "utf8");

// The report, from the tokens that now ship.
const after = readTokensFile(uiRoot);
const stillFailing = measure(after).filter((m) => m.dark < m.min || m.light < m.min);
if (stillFailing.length > 0) throw new Error(`pairs still fail after adjustment: ${stillFailing.map((m) => m.id).join(", ")}`);

const adjRows = adjustments
  .map(
    (a) =>
      `| \`${a.token}\` | ${a.theme} | \`${a.original}\` | \`${a.adjusted}\` | ${Object.entries(a.originalRatios).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")} | ${Object.entries(a.adjustedRatios).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")} |`,
  )
  .join("\n");

const report = `# Accessibility report

How the design system meets WCAG 2.2 level AA. The contrast table is written by \`skeleton/ui/scripts/contrast-report.ts\` from \`tokens.css\`, and a test (\`skeleton/ui/test/contrast.test.ts\`) fails if the table here differs from the values that ship.

## Contrast

Ratios use the WCAG 2.2 formula (V29 in the design-system spec). Minimums: 4.5:1 for text, 3:1 for the edge of a control, a focus ring or a graphic needed to understand content. Ratios are compared without rounding and shown to two decimals.

### Adjusted tokens

One token failed a required pair as designed: \`input-border\`, the edge of the text input (pairs P22 and P23). It was changed by the smallest lightness step that passes (change C29). The maintainer sees the original and the adjusted value side by side in task 6 of the spec.

| Token | Theme | Original | Adjusted | Ratios before | Ratios after |
|---|---|---|---|---|---|
${adjRows}

${TABLE_START}
${contrastTableMarkdown(after)}
${TABLE_END}

## Other checks

Each check below is added to this report by the task that builds it (task 19.7 completes it): Storybook axe runs, the Playwright axe suite, keyboard and focus tests, target size, reflow, text spacing and reduced motion.
`;
mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, report, "utf8");

console.log(`adjusted: ${adjustments.map((a) => `${a.token} (${a.theme}) ${a.original} -> ${a.adjusted} in ${a.steps} steps`).join("; ") || "none"}`);
console.log(`required pairs measured: ${PAIRS.length}; failing after adjustment: 0`);
