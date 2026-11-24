import { DIRECTIONS, ORDINAL_WORDS, STREET_SUFFIXES } from "./address-data";

const DIGIT_ORDINAL_RE = /^(\d+)(ST|ND|RD|TH)$/;

/** Maps one upper-case token. Every output token maps to itself. */
export function normaliseToken(token: string): string {
  const ordinal = DIGIT_ORDINAL_RE.exec(token);
  if (ordinal !== null) return ordinal[1] as string;
  return ORDINAL_WORDS[token] ?? DIRECTIONS[token] ?? STREET_SUFFIXES[token] ?? token;
}

/**
 * Normalises an address for matching: capital letters, no accents or punctuation,
 * single spaces, USPS suffix and direction abbreviations, ordinals as numbers.
 * A hyphen or slash between two digits is kept, as in `37-12`.
 * Normalising the result again returns it unchanged.
 */
export function normaliseAddress(text: string): string {
  // A vulgar fraction such as ½ decomposes to 1⁄2. Keep it apart from the number before it, as in 12½ → 12 1/2.
  let s = text.replace(/[\u00BC-\u00BE\u2150-\u215F\u2189]/g, " $&");
  s = s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/\u2044/g, "/");
  s = s.toLocaleUpperCase("en-US");
  s = s.replace(/&/g, " AND ");
  s = s.replace(/(\d)\s*([-/])\s*(?=\d)/g, "$1$2");
  s = s.replace(/[^A-Z0-9\s\-/]/g, " ");
  s = s.replace(/(?<!\d)[-/]|[-/](?!\d)/g, " ");
  return s
    .split(/\s+/)
    .filter((t) => t !== "")
    .map(normaliseToken)
    .join(" ");
}

/** The matching key of a place: its normalised address, locality and postcode, in that order. */
export function placeAddressKey(address?: string, locality?: string, postcode?: string): string {
  return [address, locality, postcode]
    .filter((p): p is string => p !== undefined)
    .map(normaliseAddress)
    .filter((p) => p !== "")
    .join(" ");
}
