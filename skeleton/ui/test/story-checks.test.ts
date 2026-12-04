/** The pure parts of the story checks: colour parsing and the English-only patterns. */
import { describe, expect, it } from "vitest";
import { coloursIn, englishOnlyPatterns, isAllowedColour, parseColour, toHex } from "./story-checks";

describe("parseColour", () => {
  it("reads rgb, rgba and color(srgb)", () => {
    expect(parseColour("rgb(11, 22, 17)")).toEqual({ r: 11, g: 22, b: 17, a: 1 });
    expect(parseColour("rgba(15, 33, 24, 0.06)")).toEqual({ r: 15, g: 33, b: 24, a: 0.06 });
    expect(parseColour("rgb(11 22 17 / 50%)")).toEqual({ r: 11, g: 22, b: 17, a: 0.5 });
    expect(parseColour("color(srgb 1 0.5 0 / 0.25)")).toEqual({ r: 255, g: 128, b: 0, a: 0.25 });
    expect(parseColour("none")).toBeUndefined();
    expect(parseColour("transparent")).toBeUndefined();
  });

  it("finds every colour in a shadow or gradient, and none in 'none'", () => {
    expect(coloursIn("rgba(15, 33, 24, 0.06) 0px 1px 2px 0px, rgba(15, 33, 24, 0.06) 0px 8px 24px 0px")).toHaveLength(2);
    expect(coloursIn("radial-gradient(rgb(27, 48, 36) 1.2px, rgba(0, 0, 0, 0) 1.2px)")).toHaveLength(2);
    expect(coloursIn("none")).toEqual([]);
  });

  it("writes a colour as an upper-case hex", () => {
    expect(toHex({ r: 11, g: 22, b: 17, a: 1 })).toBe("#0B1611");
  });
});

describe("isAllowedColour", () => {
  const tokens = new Set(["#0B1611", "#EEF6F0"]);
  it("allows a token, a fully transparent colour, and the shadow colour only in a shadow", () => {
    expect(isAllowedColour({ r: 11, g: 22, b: 17, a: 1 }, tokens, false)).toBe(true);
    expect(isAllowedColour({ r: 0, g: 0, b: 0, a: 0 }, tokens, false)).toBe(true);
    expect(isAllowedColour({ r: 15, g: 33, b: 24, a: 0.06 }, tokens, true)).toBe(true);
    expect(isAllowedColour({ r: 15, g: 33, b: 24, a: 0.06 }, tokens, false)).toBe(false);
  });
  it("refuses a colour that is not a token, and a half-transparent token", () => {
    expect(isAllowedColour({ r: 255, g: 0, b: 0, a: 1 }, tokens, false)).toBe(false);
    expect(isAllowedColour({ r: 11, g: 22, b: 17, a: 0.5 }, tokens, false)).toBe(false);
  });
});

describe("englishOnlyPatterns", () => {
  const patterns = englishOnlyPatterns();
  const matches = (text: string): boolean => patterns.some((p) => p.pattern.test(text));

  it("matches English catalogue text and filled templates, and not Spanish text", () => {
    expect(matches("Open")).toBe(true);
    expect(matches("3 open")).toBe(true);
    expect(matches("Loaded 2 days ago")).toBe(true);
    expect(matches("Abierto")).toBe(false);
    expect(matches("Cargado hace 2 días")).toBe(false);
  });

  it("leaves out names that are the same in both languages", () => {
    expect(matches("English")).toBe(false);
    expect(matches("Español")).toBe(false);
  });
});
