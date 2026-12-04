/**
 * Finds colour values written outside tokens.css: hex codes, rgb(), hsl(), Tailwind arbitrary colours,
 * Tailwind palette classes and CSS colour keywords. Used by test DS1 and by the story checks.
 */

export interface ColourFinding {
  line: number;
  kind: string;
  text: string;
}

const PALETTE = "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone|black|white";
const UTILITIES = "bg|text|border|fill|stroke|ring|outline|from|to|via|divide|decoration|shadow|accent|caret|placeholder";
const KEYWORDS = "red|orange|yellow|green|blue|purple|pink|brown|gray|grey|black|white|silver|gold|navy|teal|lime|aqua|cyan|magenta";

const RULES: Array<{ kind: string; re: RegExp }> = [
  { kind: "hex colour", re: /#[0-9A-Fa-f]{8}\b|#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3,4}\b(?![-\w])/g },
  { kind: "rgb() colour", re: /\brgba?\(/gi },
  { kind: "hsl() colour", re: /\bhsla?\(/gi },
  { kind: "Tailwind arbitrary colour", re: /\[(?:#|rgb|hsl|oklch|oklab|color:)/gi },
  { kind: "Tailwind palette class", re: new RegExp(`\\b(?:${UTILITIES})-(?:${PALETTE})(?:-\\d{2,3})?\\b`, "g") },
  { kind: "CSS colour keyword", re: new RegExp(`\\b(?:color|background(?:-color)?|border(?:-color)?|fill|stroke|outline(?:-color)?)\\s*:\\s*(?:${KEYWORDS})\\b`, "gi") },
];

export function findRawColours(source: string): ColourFinding[] {
  const out: ColourFinding[] = [];
  source.split("\n").forEach((text, i) => {
    for (const { kind, re } of RULES) {
      re.lastIndex = 0;
      if (re.test(text)) out.push({ line: i + 1, kind, text: text.trim() });
    }
  });
  return out;
}
