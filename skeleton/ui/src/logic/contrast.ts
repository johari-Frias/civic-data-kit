/**
 * WCAG 2.2 contrast calculations. Source: https://www.w3.org/TR/WCAG22/
 * Relative luminance formula: 0.2126 R + 0.7152 G + 0.0722 B
 * where each channel is linearised: c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4
 */

export interface Rgb { r: number; g: number; b: number }

/** Parse a 3-, 6- or 8-character hex string (with or without #) to [0,1] RGB. */
export function hexToRgb(hex: string): Rgb {
  const h = hex.replace(/^#/, "");
  if (h.length === 3) {
    return {
      r: parseInt(h[0]! + h[0]!, 16) / 255,
      g: parseInt(h[1]! + h[1]!, 16) / 255,
      b: parseInt(h[2]! + h[2]!, 16) / 255,
    };
  }
  if (h.length === 6 || h.length === 8) {
    return {
      r: parseInt(h.slice(0, 2), 16) / 255,
      g: parseInt(h.slice(2, 4), 16) / 255,
      b: parseInt(h.slice(4, 6), 16) / 255,
    };
  }
  throw new Error(`hexToRgb: invalid hex "${hex}"`);
}

function linearise(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance({ r, g, b }: Rgb): number {
  return 0.2126 * linearise(r) + 0.7152 * linearise(g) + 0.0722 * linearise(b);
}

/**
 * WCAG 2.2 contrast ratio between two colours.
 * Result is in [1, 21]. Symmetric: contrastRatio(a,b) === contrastRatio(b,a).
 */
export function contrastRatio(fg: string, bg: string): number {
  const lFg = relativeLuminance(hexToRgb(fg));
  const lBg = relativeLuminance(hexToRgb(bg));
  const lighter = Math.max(lFg, lBg);
  const darker = Math.min(lFg, lBg);
  return (lighter + 0.05) / (darker + 0.05);
}
