/**
 * Task 3.1: Property test DS4 for contrastRatio.
 * - Symmetry: contrastRatio(a,b) === contrastRatio(b,a)
 * - Range: result is in [1, 21]
 * - Black on white is 21:1
 * - Any colour on itself is 1:1
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../src/logic/contrast";

const RUNS = { numRuns: 200 } as const;

const hexColor = fc
  .tuple(
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
  )
  .map(([r, g, b]) => `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`);

describe("DS4: contrastRatio", () => {
  it("is symmetric", () => {
    fc.assert(
      fc.property(hexColor, hexColor, (a, b) => {
        const ab = contrastRatio(a, b);
        const ba = contrastRatio(b, a);
        expect(Math.abs(ab - ba)).toBeLessThan(1e-10);
      }),
      RUNS,
    );
  });

  it("is always in [1, 21]", () => {
    fc.assert(
      fc.property(hexColor, hexColor, (a, b) => {
        const r = contrastRatio(a, b);
        expect(r).toBeGreaterThanOrEqual(1);
        expect(r).toBeLessThanOrEqual(21.1); // slight float tolerance
      }),
      RUNS,
    );
  });

  it("black on white is 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
  });

  it("any colour on itself is 1", () => {
    fc.assert(
      fc.property(hexColor, (c) => {
        expect(contrastRatio(c, c)).toBeCloseTo(1, 10);
      }),
      RUNS,
    );
  });
});
