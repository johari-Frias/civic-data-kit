/**
 * Finds user-facing strings written directly in a component: text between JSX tags, and string values of the props
 * that screen readers or people read. Every such string belongs in a catalogue or in a prop (requirement 6.1).
 */

export interface StringFinding {
  line: number;
  kind: "JSX text" | "string prop";
  text: string;
}

const TEXT_PROPS = "aria-label|aria-description|aria-roledescription|title|alt|placeholder|label|description|heading|caption";

/** JSX text between an opening tag and the next tag or expression: letters, no braces. */
/** An opening tag, whose attributes hold no `|`, `,` or `;` (so a TypeScript generic is not a tag), then text up to the next tag or expression. */
const JSX_TEXT = /<([A-Za-z][\w.:-]*)(?:\s[^<>|,;]*)?(?<!=)>([^<>{}=;]*[A-Za-z]{2,}[^<>{};]*)(?=<|\{)/g;

/** Type names that open a TypeScript generic such as `Array<string>`, never a JSX element. */
const TYPE_NAMES = new Set(["string", "number", "boolean", "unknown", "any", "never", "void", "null", "undefined", "object", "symbol", "bigint"]);
const STRING_PROP = new RegExp(`\\b(?:${TEXT_PROPS})="([^"{}]*[A-Za-z]{2,}[^"]*)"`, "g");

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

export function findHardcodedStrings(source: string): StringFinding[] {
  const out: StringFinding[] = [];
  for (const m of source.matchAll(JSX_TEXT)) {
    const text = (m[2] as string).trim();
    if (TYPE_NAMES.has(m[1] as string) || /^[)(,:\]|&.]/.test(text)) continue;
    // generics, arrow functions and comparison operators are not JSX text
    if (text === "" || /^[=-]$/.test(text) || /^\s*=>/.test(text)) continue;
    if (/^[A-Za-z0-9_$.,\s()[\]:|&?"']*$/.test(text) && !/\s/.test(text) && /[A-Z]/.test(text[0] as string) === false && text.length < 3) continue;
    out.push({ line: lineOf(source, m.index ?? 0), kind: "JSX text", text });
  }
  for (const m of source.matchAll(STRING_PROP)) {
    out.push({ line: lineOf(source, m.index ?? 0), kind: "string prop", text: (m[1] as string).trim() });
  }
  return out;
}
