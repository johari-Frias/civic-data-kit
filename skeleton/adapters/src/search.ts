import { cell, parseNumber, refColumns, type FieldRef, type RawRow } from "@civic-data-kit/core";
import { searchReferenceColumns } from "./rows";
import type { SearchQuery } from "./types";

/**
 * A search plan: the structure of the conditions a search places in a query.
 * Every value comes from cleaned search text, so it holds only `A`–`Z`, `0`–`9`, space, `'`, `-`, `/` and `&`.
 */
export type PlanNode =
  | { op: "eq"; column: string; value: string }
  | { op: "prefix"; column: string; value: string }
  | { op: "and"; nodes: PlanNode[] }
  | { op: "or"; nodes: PlanNode[] };

/** The most characters search text keeps. */
export const SEARCH_TEXT_MAX = 100;

const OUTSIDE_ALPHABET_RE = /[^A-Z0-9 '\-/&]/g;
const NUMBER_WORD_RE = /^\d{1,15}$/;

/**
 * Cleans search text (requirement 6.1):
 * 1. keep the first 100 code points;
 * 2. decompose with NFKD and remove combining marks;
 * 3. upper-case with `toLocaleUpperCase("en-US")`;
 * 4. replace every character other than `A`–`Z`, `0`–`9`, space, `'`, `-`, `/` and `&` with a space;
 * 5. collapse runs of whitespace and trim;
 * 6. keep the first 100 characters again and trim, because steps 2 and 3 can lengthen the text
 *    (for example `㎞` becomes `KM` and `ß` becomes `SS`).
 */
export function cleanSearchText(text: string): string {
  const first = Array.from(text).slice(0, SEARCH_TEXT_MAX).join("");
  const cleaned = first
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleUpperCase("en-US")
    .replace(OUTSIDE_ALPHABET_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, SEARCH_TEXT_MAX).trim();
}

/**
 * A string literal for a portal query: the value in single quotes, with every `'` inside doubled (V7, V35).
 * Socrata and ArcGIS read a backslash as an ordinary character (V14, V40). CKAN reads a backslash before a quote
 * as an escape (V31), so only cleaned search text, which holds no backslash, goes into CKAN SQL.
 */
export function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** The kit type of each column of a column list, by field name. */
export function columnTypes(columns: ReadonlyArray<{ fieldName: string; dataTypeName: string }>): Record<string, string> {
  const types: Record<string, string> = {};
  for (const c of columns) Object.defineProperty(types, c.fieldName, { value: c.dataTypeName, enumerable: true, writable: true, configurable: true });
  return types;
}

/** The reference columns of a search query that are missing from a column-type table. Adapters report them as `schema-drift`. */
export function missingSearchColumns(query: Pick<SearchQuery, "address" | "tradeName">, types: Readonly<Record<string, string>>): string[] {
  return searchReferenceColumns(query).filter((c) => !Object.hasOwn(types, c));
}

/** A node, or `false` for a node that cannot hold. */
type Built = PlanNode | false;

function typeOf(types: Readonly<Record<string, string>>, column: string): string {
  return types[column] as string;
}

function eq(types: Readonly<Record<string, string>>, column: string, word: string): Built {
  const type = typeOf(types, column);
  if (type === "text") return { op: "eq", column, value: word };
  if (type === "number" && NUMBER_WORD_RE.test(word)) return { op: "eq", column, value: word };
  return false;
}

function prefix(types: Readonly<Record<string, string>>, column: string, value: string): Built {
  return typeOf(types, column) === "text" ? { op: "prefix", column, value } : false;
}

function and(nodes: Built[]): Built {
  if (nodes.some((n) => n === false)) return false;
  const kept = nodes as PlanNode[];
  return kept.length === 1 ? (kept[0] as PlanNode) : { op: "and", nodes: kept };
}

function or(nodes: Built[]): Built {
  const kept = nodes.filter((n): n is PlanNode => n !== false);
  if (kept.length === 0) return false;
  return kept.length === 1 ? (kept[0] as PlanNode) : { op: "or", nodes: kept };
}

function addressBranch(ref: FieldRef, text: string, types: Readonly<Record<string, string>>): Built {
  if (typeof ref === "string") return prefix(types, ref, text);
  if ("first" in ref) return or(ref.first.map((c) => prefix(types, c, text)));
  const [first, second] = ref.join as [string, string];
  const words = text.split(" ");
  const word = words[0] as string;
  const rest = words.slice(1).join(" ");
  if (/\d/.test(word)) return rest === "" ? eq(types, first, word) : and([eq(types, first, word), prefix(types, second, rest)]);
  return prefix(types, second, text);
}

/**
 * The search plan for a query (design.md, "Search plans"), or undefined when no request should be made:
 * the cleaned text is empty, or no node can hold.
 * `types` maps each column to its kit type, from the adapter's column list. Callers check
 * `missingSearchColumns` first; a missing reference column here is a programmer error and throws.
 */
export function buildSearchPlan(query: SearchQuery, types: Readonly<Record<string, string>>): PlanNode | undefined {
  const missing = missingSearchColumns(query, types);
  if (missing.length > 0) throw new Error(`buildSearchPlan: no type for ${missing.map((c) => JSON.stringify(c)).join(", ")}. Check missingSearchColumns first.`);
  const text = cleanSearchText(query.text);
  if (text === "") return undefined;
  const branches: Built[] = [];
  if (query.address !== undefined) branches.push(addressBranch(query.address, text, types));
  if (query.tradeName !== undefined) branches.push(or(refColumns(query.tradeName).map((c) => prefix(types, c, text))));
  const plan = or(branches);
  return plan === false ? undefined : plan;
}

/**
 * Applies a plan to a row in memory, with the same rules as the portals: core's `cell`, then
 * `toLocaleUpperCase("en-US")`, then equality or `startsWith`; core's `parseNumber` for numbers.
 * Snapshot search and the fake portals use it.
 */
export function evaluatePlan(plan: PlanNode, row: RawRow, types: Readonly<Record<string, string>>): boolean {
  switch (plan.op) {
    case "and":
      return plan.nodes.every((n) => evaluatePlan(n, row, types));
    case "or":
      return plan.nodes.some((n) => evaluatePlan(n, row, types));
    case "prefix": {
      if (types[plan.column] !== "text") return false;
      const value = cell(row, plan.column);
      return value !== undefined && value.toLocaleUpperCase("en-US").startsWith(plan.value);
    }
    case "eq": {
      const value = cell(row, plan.column);
      if (value === undefined) return false;
      const type = types[plan.column];
      if (type === "text") return value.toLocaleUpperCase("en-US") === plan.value;
      if (type === "number" && NUMBER_WORD_RE.test(plan.value)) {
        const n = parseNumber(value);
        return n.ok && n.value === Number(plan.value);
      }
      return false;
    }
  }
}
