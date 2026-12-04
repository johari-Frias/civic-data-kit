/**
 * Tasks 3.2 and 3.3: the contrast of every pair in design.md "Pair table", measured from tokens.css,
 * the report table, and DS5 (the adjusted values are the smallest that pass).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../src/logic/contrast";
import {
  PAIRS,
  contrastTableMarkdown,
  measure,
  readTokensFile,
  stepLightness,
  tableInReport,
} from "../scripts/contrast-lib";

const uiRoot = join(import.meta.dirname, "..");
const repoRoot = join(uiRoot, "..", "..");
const tokens = readTokensFile(uiRoot);

interface Adjustment {
  token: string;
  theme: "light" | "dark";
  original: string;
  adjusted: string;
  steps: number;
  against: string[];
}
const adjustments = (JSON.parse(readFileSync(join(uiRoot, "token-adjustments.json"), "utf8")) as { adjustments: Adjustment[] }).adjustments;

describe("the pair table", () => {
  it("has the 34 pairs of design.md", () => {
    expect(PAIRS.map((p) => p.id)).toEqual(Array.from({ length: 34 }, (_, i) => `P${i + 1}`));
  });

  for (const m of measure(tokens)) {
    it(`${m.id} ${m.fg} on ${m.bg} (${m.where}) reaches ${m.min}:1 in both themes`, () => {
      expect(m.dark, `dark ${m.dark}`).toBeGreaterThanOrEqual(m.min);
      expect(m.light, `light ${m.light}`).toBeGreaterThanOrEqual(m.min);
    });
  }
});

describe("the report", () => {
  it("holds the table computed from tokens.css", () => {
    const report = readFileSync(join(repoRoot, "docs", "reports", "accessibility.md"), "utf8");
    expect(tableInReport(report)).toBe(contrastTableMarkdown(tokens));
  });
});

describe("DS5: each adjusted value is the smallest that passes", () => {
  it("records at least one adjustment (input-border, C29)", () => {
    expect(adjustments.map((a) => `${a.token}:${a.theme}`).sort()).toEqual(["input-border:dark", "input-border:light"]);
  });

  for (const a of adjustments) {
    const set = tokens[a.theme];
    const required = PAIRS.filter((p) => p.fg === a.token);

    it(`${a.token} (${a.theme}) in tokens.css is the recorded adjusted value`, () => {
      expect(set[a.token]).toBe(a.adjusted);
    });

    it(`${a.token} (${a.theme}) passes every required pair it is in`, () => {
      for (const p of required) expect(contrastRatio(a.adjusted, set[p.bg] as string), p.id).toBeGreaterThanOrEqual(p.min);
    });

    it(`${a.token} (${a.theme}): the value one step closer to the original fails one`, () => {
      const closer = stepLightness(a.original, (a.theme === "dark" ? 1 : -1) * (a.steps - 1));
      const fails = required.some((p) => contrastRatio(closer, set[p.bg] as string) < p.min);
      expect(fails, `${closer} still passes`).toBe(true);
    });

    it(`${a.token} (${a.theme}): the original failed a required pair`, () => {
      const fails = required.some((p) => contrastRatio(a.original, set[p.bg] as string) < p.min);
      expect(fails).toBe(true);
    });
  }
});
