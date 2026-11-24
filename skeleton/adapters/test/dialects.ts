/**
 * Parsers for exactly the query text the adapters emit (design.md, "Search plans", "Socrata adapter",
 * "CKAN adapter" and "ArcGIS adapter"). Each returns the structure it read, or an error. They are strict:
 * text the builders never emit is an error, so a builder that drifts from the design fails the tests.
 *
 * Forms, with `'v'` a string literal in which every `'` is doubled:
 *
 * | Node          | Socrata `$where`             | CKAN SQL                | ArcGIS `where`          |
 * |---------------|------------------------------|-------------------------|-------------------------|
 * | eq, text      | `upper(c) = 'v'`             | `upper("c") = 'v'`      | `UPPER(c) = 'v'`        |
 * | eq, number    | `c = 'v'`                    | `"c" = v`               | `c = v`                 |
 * | prefix        | `starts_with(upper(c), 'v')` | `upper("c") LIKE 'v%'`  | `UPPER(c) LIKE 'v%'`    |
 * | and, or       | `(a AND b)`, `(a OR b)`, two or more children, one operator per group               |
 *
 * Row conditions (`Equals`): Socrata `c = 'v'` and ArcGIS `c = 'v'` or `c = 12`, joined with ` AND `;
 * ArcGIS `1=1` for none. CKAN row conditions go in the JSON `filters` parameter, never in SQL.
 *
 * CKAN SQL: `SELECT DISTINCT "c1", "c2" FROM "<resourceId>" WHERE <plan> ORDER BY "c1", "c2" LIMIT <n>`.
 * Like CKAN, the CKAN parser treats a backslash before a quote as an error (V31).
 *
 * Plan literals hold only the cleaned search alphabet: `A`–`Z`, `0`–`9`, space, `'`, `-`, `/` and `&`.
 * A number literal in a plan matches `^\d{1,15}$`. A LIKE pattern is a plan literal followed by one `%`.
 */
import type { Equals } from "../src/types";
import type { PlanNode } from "../src/search";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*/;
const PLAN_VALUE_RE = /^[A-Z0-9 '\-/&]+$/;
const PLAN_NUMBER_RE = /^\d{1,15}$/;
const ARCGIS_NUMBER_RE = /^-?\d+(\.\d+)?/;

class Failure extends Error {}

class Reader {
  pos = 0;
  constructor(
    readonly text: string,
    readonly backslashEscapesQuote: boolean,
  ) {}

  fail(message: string): never {
    throw new Failure(`${message} at position ${this.pos}`);
  }

  startsWith(s: string): boolean {
    return this.text.startsWith(s, this.pos);
  }

  expect(s: string): void {
    if (!this.startsWith(s)) this.fail(`expected ${JSON.stringify(s)}`);
    this.pos += s.length;
  }

  accept(s: string): boolean {
    if (!this.startsWith(s)) return false;
    this.pos += s.length;
    return true;
  }

  identifier(): string {
    const m = IDENT_RE.exec(this.text.slice(this.pos));
    if (m === null) this.fail("expected a plain identifier");
    this.pos += m[0].length;
    return m[0];
  }

  quotedIdentifier(): string {
    this.expect('"');
    const name = this.identifier();
    this.expect('"');
    return name;
  }

  /** A string literal: `'...'`, with `''` for a quote inside. */
  literal(): string {
    this.expect("'");
    let out = "";
    for (;;) {
      if (this.pos >= this.text.length) this.fail("unterminated string literal");
      const ch = this.text[this.pos] as string;
      if (ch === "\\" && this.backslashEscapesQuote && this.text[this.pos + 1] === "'") this.fail("a backslash before a quote, which CKAN reads as an escape");
      if (ch === "'") {
        if (this.text[this.pos + 1] === "'") {
          out += "'";
          this.pos += 2;
          continue;
        }
        this.pos += 1;
        return out;
      }
      out += ch;
      this.pos += 1;
    }
  }

  planValue(): string {
    const value = this.literal();
    if (!PLAN_VALUE_RE.test(value)) this.fail("a plan literal outside the cleaned search alphabet");
    return value;
  }

  /** A LIKE pattern: a plan value followed by one `%`. Returns the value. */
  likePattern(): string {
    const pattern = this.literal();
    if (!pattern.endsWith("%")) this.fail("a LIKE pattern that does not end in %");
    const value = pattern.slice(0, -1);
    if (/[%_\\]/.test(value)) this.fail("a LIKE pattern with a wildcard or backslash before the end");
    if (!PLAN_VALUE_RE.test(value)) this.fail("a LIKE pattern outside the cleaned search alphabet");
    return value;
  }

  planNumber(): string {
    const m = /^\d+/.exec(this.text.slice(this.pos));
    if (m === null || !PLAN_NUMBER_RE.test(m[0])) this.fail("expected a whole number of 1 to 15 digits");
    this.pos += m[0].length;
    return m[0];
  }

  end(): void {
    if (this.pos !== this.text.length) this.fail("unexpected text");
  }
}

function run<T>(parse: () => T): Parsed<T> {
  try {
    return { ok: true, value: parse() };
  } catch (error) {
    if (error instanceof Failure) return { ok: false, error: error.message };
    throw error;
  }
}

type Types = Readonly<Record<string, string>> | undefined;

function checkType(r: Reader, types: Types, column: string, wanted: string): void {
  if (types === undefined) return;
  if (!Object.hasOwn(types, column)) r.fail(`column ${JSON.stringify(column)} is not in the table`);
  if (types[column] !== wanted) r.fail(`column ${JSON.stringify(column)} is ${types[column]}, not ${wanted}`);
}

/** Parses `(a AND b ...)` or `(a OR b ...)` with `leaf` for the other nodes. */
function node(r: Reader, leaf: () => PlanNode): PlanNode {
  if (!r.accept("(")) return leaf();
  const first = node(r, leaf);
  const op = r.startsWith(" AND ") ? "and" : r.startsWith(" OR ") ? "or" : r.fail("expected AND or OR");
  const separator = op === "and" ? " AND " : " OR ";
  const nodes = [first];
  while (r.accept(separator)) nodes.push(node(r, leaf));
  r.expect(")");
  return { op, nodes };
}

function equalsList<T>(r: Reader, condition: () => T): T[] {
  const out = [condition()];
  while (r.accept(" AND ")) out.push(condition());
  r.end();
  return out;
}

// ---------------------------------------------------------------- Socrata

/** A Socrata `$where` holding row conditions: `c = 'v'` joined with ` AND `. */
export function parseSoqlEquals(where: string): Parsed<Equals[]> {
  return run(() => {
    const r: Reader = new Reader(where, false);
    return equalsList(r, (): Equals => {
      const column = r.identifier();
      r.expect(" = ");
      return { column, value: r.literal() };
    });
  });
}

/** A Socrata `$where` holding a search plan. With `types`, each form must suit its column's kit type. */
export function parseSoqlPlan(where: string, types?: Readonly<Record<string, string>>): Parsed<PlanNode> {
  return run(() => {
    const r: Reader = new Reader(where, false);
    const leaf = (): PlanNode => {
      if (r.accept("starts_with(upper(")) {
        const column = r.identifier();
        r.expect("), ");
        const value = r.planValue();
        r.expect(")");
        checkType(r, types, column, "text");
        return { op: "prefix", column, value };
      }
      if (r.accept("upper(")) {
        const column = r.identifier();
        r.expect(") = ");
        const value = r.planValue();
        checkType(r, types, column, "text");
        return { op: "eq", column, value };
      }
      const column = r.identifier();
      r.expect(" = ");
      const value = r.literal();
      if (!PLAN_NUMBER_RE.test(value)) r.fail("a number comparison whose literal is not a whole number of 1 to 15 digits");
      checkType(r, types, column, "number");
      return { op: "eq", column, value };
    };
    const plan = node(r, leaf);
    r.end();
    return plan;
  });
}

// ---------------------------------------------------------------- CKAN

export interface CkanSql {
  columns: string[];
  resourceId: string;
  plan: PlanNode;
  orderBy: string[];
  limit: number;
}

function quotedList(r: Reader): string[] {
  const out = [r.quotedIdentifier()];
  while (r.accept(", ")) out.push(r.quotedIdentifier());
  return out;
}

/** A CKAN `datastore_search_sql` statement as the CKAN adapter builds it. */
export function parseCkanSql(sql: string, types?: Readonly<Record<string, string>>): Parsed<CkanSql> {
  return run(() => {
    const r: Reader = new Reader(sql, true);
    r.expect("SELECT DISTINCT ");
    const columns = quotedList(r);
    r.expect(" FROM ");
    r.expect('"');
    const m = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.exec(sql.slice(r.pos));
    if (m === null) r.fail("expected a resource ID");
    r.pos += m[0].length;
    r.expect('"');
    r.expect(" WHERE ");
    const leaf = (): PlanNode => {
      if (r.accept("upper(")) {
        const column = r.quotedIdentifier();
        r.expect(")");
        if (r.accept(" LIKE ")) {
          const value = r.likePattern();
          checkType(r, types, column, "text");
          return { op: "prefix", column, value };
        }
        r.expect(" = ");
        const value = r.planValue();
        checkType(r, types, column, "text");
        return { op: "eq", column, value };
      }
      const column = r.quotedIdentifier();
      r.expect(" = ");
      const value = r.planNumber();
      checkType(r, types, column, "number");
      return { op: "eq", column, value };
    };
    const plan = node(r, leaf);
    r.expect(" ORDER BY ");
    const orderBy = quotedList(r);
    r.expect(" LIMIT ");
    const limitText = /^\d+/.exec(sql.slice(r.pos));
    if (limitText === null) r.fail("expected a limit");
    r.pos += limitText[0].length;
    r.end();
    return { columns, resourceId: m[0], plan, orderBy, limit: Number(limitText[0]) };
  });
}

// ---------------------------------------------------------------- ArcGIS

/** One ArcGIS row condition: `c = 'v'` (quoted) or `c = 12` (a number). */
export interface ArcgisEquals {
  column: string;
  value: string;
  quoted: boolean;
}

/** An ArcGIS `where` holding row conditions, or `1=1` for none. */
export function parseArcgisEquals(where: string): Parsed<ArcgisEquals[]> {
  return run(() => {
    if (where === "1=1") return [];
    const r: Reader = new Reader(where, false);
    return equalsList(r, (): ArcgisEquals => {
      const column = r.identifier();
      r.expect(" = ");
      if (r.startsWith("'")) return { column, value: r.literal(), quoted: true };
      const m = ARCGIS_NUMBER_RE.exec(where.slice(r.pos));
      if (m === null) r.fail("expected a string literal or a number");
      r.pos += m[0].length;
      return { column, value: m[0], quoted: false };
    });
  });
}

/** An ArcGIS `where` holding a search plan. */
export function parseArcgisPlan(where: string, types?: Readonly<Record<string, string>>): Parsed<PlanNode> {
  return run(() => {
    const r: Reader = new Reader(where, false);
    const leaf = (): PlanNode => {
      if (r.accept("UPPER(")) {
        const column = r.identifier();
        r.expect(")");
        if (r.accept(" LIKE ")) {
          const value = r.likePattern();
          checkType(r, types, column, "text");
          return { op: "prefix", column, value };
        }
        r.expect(" = ");
        const value = r.planValue();
        checkType(r, types, column, "text");
        return { op: "eq", column, value };
      }
      const column = r.identifier();
      r.expect(" = ");
      const value = r.planNumber();
      checkType(r, types, column, "number");
      return { op: "eq", column, value };
    };
    const plan = node(r, leaf);
    r.end();
    return plan;
  });
}
