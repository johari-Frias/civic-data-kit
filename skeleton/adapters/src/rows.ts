import { formatPath, refColumns, type RawRow } from "@civic-data-kit/core";
import type { z } from "zod";
import { PortalError } from "./errors";
import { PLAIN_IDENTIFIER_RE, RowQuerySchema, SearchQuerySchema, type PortalType, type RowQuery, type SearchQuery } from "./types";

/** True for a plain identifier: letters, digits and underscores, not starting with a digit (decision 14). */
export function isPlainIdentifier(name: string): boolean {
  return PLAIN_IDENTIFIER_RE.test(name);
}

/** `columns` without any blocked field. Blocked fields are compared without regard to case. */
export function allowedColumns(columns: readonly string[], blockedFields: readonly string[]): string[] {
  const blocked = new Set(blockedFields.map((b) => b.toLowerCase()));
  return columns.filter((c) => !blocked.has(c.toLowerCase()));
}

/**
 * The column filter. Walks `allowed`, never the record's own keys, and copies a value only when it is
 * a string, `true` or `false`, or a finite number. Everything else, `null` included, is left out.
 */
export function toRawRow(record: Record<string, unknown>, allowed: readonly string[]): RawRow {
  const row: RawRow = {};
  for (const column of allowed) {
    if (!Object.hasOwn(record, column)) continue;
    const value = record[column];
    if (typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) {
      Object.defineProperty(row, column, { value, enumerable: true, writable: true, configurable: true });
    }
  }
  return row;
}

/** Where a refused query would have gone: the portal and the endpoint without a query string. */
export interface ErrorPlace {
  portal: PortalType;
  endpoint: string;
}

/**
 * The source block in one portal's form, checked with core's schema for that form, so that an adapter builds
 * URLs only from a valid block. A block of another form, or an invalid one, is refused with `invalid-query`
 * before any request.
 */
export function sourceOfForm<T>(schema: z.ZodType<T>, source: unknown, portal: PortalType): T {
  const parsed = schema.safeParse(source);
  if (parsed.success) return parsed.data;
  const landing = typeof source === "object" && source !== null ? (source as { landingUrl?: unknown }).landingUrl : undefined;
  throw new PortalError({
    code: "invalid-query",
    portal,
    endpoint: typeof landing === "string" ? landing : "",
    attempts: 0,
    detail: `the source block is not a valid ${portal} source block (${parsed.error.issues.map((i) => formatPath(i.path) || "source").join(", ")})`,
  });
}

interface QueryProblem {
  detail: string;
  column?: string;
}

const COLUMN_FIELDS = new Set<PropertyKey>(["columns", "where", "address", "tradeName"]);

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let at = input;
  for (const key of path) at = typeof at === "object" && at !== null ? (at as Record<PropertyKey, unknown>)[key] : undefined;
  return at;
}

function zodProblems(error: z.ZodError, input: unknown): QueryProblem[] {
  return error.issues.map((issue) => {
    const path = formatPath(issue.path);
    const message = issue.code === "invalid_union" ? "must be a plain column name, a join or a first-of list of plain column names" : issue.message;
    const problem: QueryProblem = { detail: path === "" ? message : `${path} ${message}` };
    // Name the column when the issue is about a column name. Never name a value: it comes from data.
    const last = issue.path[issue.path.length - 1];
    if (COLUMN_FIELDS.has(issue.path[0] as PropertyKey) && last !== "value" && last !== "separator") {
      const at = valueAt(input, issue.path);
      if (typeof at === "string") problem.column = at;
    }
    return problem;
  });
}

function refuse(at: ErrorPlace, problems: QueryProblem[]): never {
  const columns = [...new Set(problems.map((p) => p.column).filter((c): c is string => c !== undefined))];
  throw new PortalError({
    code: "invalid-query",
    portal: at.portal,
    endpoint: at.endpoint,
    columns,
    attempts: 0,
    detail: problems.map((p) => p.detail).join("; "),
  });
}

function blockedSet(blockedFields: readonly string[]): Set<string> {
  return new Set(blockedFields.map((b) => b.toLowerCase()));
}

/**
 * Validates a row query before any request. Throws `PortalError` `invalid-query` naming each column or field at fault:
 * a schema failure, a blocked column (compared without regard to case), or a condition on a column the query does not return.
 */
export function validateRowQuery(query: unknown, at: ErrorPlace): RowQuery {
  const parsed = RowQuerySchema.safeParse(query);
  if (!parsed.success) refuse(at, zodProblems(parsed.error, query));
  const q = parsed.data;
  const blocked = blockedSet(q.blockedFields);
  const returned = new Set(q.columns);
  const problems: QueryProblem[] = [];
  q.columns.forEach((column, i) => {
    if (blocked.has(column.toLowerCase())) problems.push({ column, detail: `columns[${i}] is a blocked field` });
  });
  q.where.forEach(({ column }, i) => {
    if (blocked.has(column.toLowerCase())) problems.push({ column, detail: `where[${i}].column is a blocked field` });
    else if (!returned.has(column)) problems.push({ column, detail: `where[${i}].column is not one of the query's columns` });
  });
  if (problems.length > 0) refuse(at, problems);
  return q;
}

/** The columns a search query's address and trade-name references name, in order, without repeats. */
export function searchReferenceColumns(query: Pick<SearchQuery, "address" | "tradeName">): string[] {
  const columns: string[] = [];
  for (const ref of [query.address, query.tradeName]) if (ref !== undefined) columns.push(...refColumns(ref));
  return [...new Set(columns)];
}

/**
 * Validates a search query before any request, as `validateRowQuery` does. A reference column must also be
 * one of the query's columns. The search text is never placed in a message.
 */
export function validateSearchQuery(query: unknown, at: ErrorPlace): SearchQuery {
  const parsed = SearchQuerySchema.safeParse(query);
  if (!parsed.success) refuse(at, zodProblems(parsed.error, query));
  const q = parsed.data;
  const blocked = blockedSet(q.blockedFields);
  const returned = new Set(q.columns);
  const problems: QueryProblem[] = [];
  q.columns.forEach((column, i) => {
    if (blocked.has(column.toLowerCase())) problems.push({ column, detail: `columns[${i}] is a blocked field` });
  });
  for (const name of ["address", "tradeName"] as const) {
    const ref = q[name];
    if (ref === undefined) continue;
    for (const column of refColumns(ref)) {
      if (blocked.has(column.toLowerCase())) problems.push({ column, detail: `${name} names a blocked field` });
      else if (!returned.has(column)) problems.push({ column, detail: `${name} names a column that is not one of the query's columns` });
    }
  }
  if (problems.length > 0) refuse(at, problems);
  return q;
}
