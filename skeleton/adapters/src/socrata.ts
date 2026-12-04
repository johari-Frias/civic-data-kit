/**
 * The Socrata adapter (design.md, "Socrata adapter"). Rows come from SODA 2.1 `/resource/{id}.json`, which answers
 * cross-origin requests without a token (V10, decision 7). Column lists come from `/api/views/{id}/columns.json`
 * and the update time from `/api/views/{id}.json` (V11, V12). The row count, when asked for, is a full-table
 * `$select=count(*) AS n` (C48). `$q` is never used (C19).
 */
import { SocrataSourceSchema, type Column, type SocrataSource } from "@civic-data-kit/core";
import { z } from "zod";
import { socrataType } from "./column-types";
import { optionalCount, PortalError } from "./errors";
import { getJson, MetadataCache, type JsonRequest, type JsonResponse, type PortalFailure, type ResolvedContext } from "./http";
import { pageSizeFor, readPages, type Page } from "./paging";
import { allowedColumns, sourceOfForm, toRawRow, validateRowQuery, validateSearchQuery, type ErrorPlace } from "./rows";
import { buildSearchPlan, cleanSearchText, columnTypes, missingSearchColumns, quoteLiteral, type PlanNode } from "./search";
import type { AddressHit, DatasetMeta, PortalAdapter, Source } from "./types";

/** The largest `$limit`: the SODA 2.0 limit, which 2.1 also accepts (V1, V3). */
export const SOCRATA_PAGE_MAX = 50_000;

/** The error code of an unknown column (V17). */
const NO_SUCH_COLUMN = "query.soql.no-such-column";

/** A column name a portal echoes back in an error: Socrata names may start with `:` (V12). */
const ECHOED_COLUMN_RE = /^[:@A-Za-z0-9_]{1,100}$/;

/** The largest whole number of seconds that a JavaScript date can hold. */
const MAX_DATE_SECONDS = 8_640_000_000_000;

const ColumnsSchema = z.array(z.object({ fieldName: z.string(), name: z.string(), dataTypeName: z.string() }));
const ViewSchema = z.object({ rowsUpdatedAt: z.int().min(0).max(MAX_DATE_SECONDS).nullish() });
const CountSchema = z.tuple([z.object({ n: z.string().regex(/^\d{1,15}$/) })]);
const RowsSchema = z.array(z.looseObject({ ":id": z.string() }));
const HitsSchema = z.array(z.looseObject({}));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Socrata's rules for a response that is not retried: HTTP 400 with `query.soql.no-such-column` is `schema-drift`
 * naming `data.column` (V17); other 400, 401 and 403 are `rejected-query`; 404 is `not-found`.
 */
export function socrataFailure({ status, body }: { status: number; body: unknown }): PortalFailure | undefined {
  const b = isObject(body) ? body : {};
  const portalCode = typeof b.errorCode === "string" ? b.errorCode : typeof b.code === "string" ? b.code : undefined;
  const failure = (f: PortalFailure): PortalFailure => (portalCode === undefined ? f : { ...f, portalCode });
  if (status === 400 && portalCode === NO_SUCH_COLUMN) {
    const column = isObject(b.data) && typeof b.data.column === "string" && ECHOED_COLUMN_RE.test(b.data.column) ? b.data.column : undefined;
    return failure(column === undefined ? { code: "schema-drift" } : { code: "schema-drift", columns: [column] });
  }
  if (status === 404) return failure({ code: "not-found" });
  if (status === 400 || status === 401 || status === 403) return failure({ code: "rejected-query" });
  return portalCode === undefined ? undefined : failure({ code: status >= 500 ? "server-error" : "rejected-query" });
}

/** A search plan as a Socrata `$where` (design.md, "Search plans"). */
export function renderSoqlPlan(plan: PlanNode, types: Readonly<Record<string, string>>): string {
  switch (plan.op) {
    case "and":
    case "or":
      return `(${plan.nodes.map((n) => renderSoqlPlan(n, types)).join(plan.op === "and" ? " AND " : " OR ")})`;
    case "prefix":
      return `starts_with(upper(${plan.column}), ${quoteLiteral(plan.value)})`;
    case "eq":
      return types[plan.column] === "number" ? `${plan.column} = ${quoteLiteral(plan.value)}` : `upper(${plan.column}) = ${quoteLiteral(plan.value)}`;
  }
}

/** Row conditions as a Socrata `$where`: `{column} = '{value}'` for every column type, joined with `AND` (V19). */
export function renderSoqlEquals(where: ReadonlyArray<{ column: string; value: string }>): string {
  return where.map((e) => `${e.column} = ${quoteLiteral(e.value)}`).join(" AND ");
}

function columnsUrl(s: SocrataSource): string {
  return `https://${s.domain}/api/views/${s.id}/columns.json`;
}

function viewUrl(s: SocrataSource): string {
  return `https://${s.domain}/api/views/${s.id}.json`;
}

function rowsEndpoint(s: SocrataSource): string {
  return `https://${s.domain}/resource/${s.id}.json`;
}

function rowsUrl(s: SocrataSource, params: Record<string, string>): string {
  return `${rowsEndpoint(s)}?${new URLSearchParams(params).toString()}`;
}

/** The Socrata adapter for one context. */
export function socrataAdapter(context: ResolvedContext): PortalAdapter {
  const columnLists = new MetadataCache<Column[]>(context);

  const get = <T>(url: string, schema: z.ZodType<T>): Promise<JsonResponse<T>> => {
    const request: JsonRequest<T> = { portal: "socrata", url, schema, failure: socrataFailure };
    if (context.socrataAppToken !== undefined) request.token = context.socrataAppToken;
    return getJson(request, context);
  };

  const source = (s: Source): SocrataSource => sourceOfForm(SocrataSourceSchema, s, "socrata");

  const listColumns = async (s: SocrataSource): Promise<Column[]> => {
    const url = columnsUrl(s);
    const columns = await columnLists.get(url, async () =>
      (await get(url, ColumnsSchema)).body.map((c) => ({ fieldName: c.fieldName, name: c.name, dataTypeName: socrataType(c.dataTypeName) })),
    );
    return columns.map((c) => ({ ...c }));
  };

  const readRowsUpdatedAt = async (s: SocrataSource): Promise<number | undefined> => (await get(viewUrl(s), ViewSchema)).body.rowsUpdatedAt ?? undefined;

  return {
    listColumns: async (s) => listColumns(source(s)),

    async getDatasetMeta(s, options): Promise<DatasetMeta> {
      const src = source(s);
      // Each request settles on its own, so a failed count never drops the update time (C48).
      const [updated, count] = await Promise.allSettled([
        readRowsUpdatedAt(src),
        optionalCount(options?.rowCount !== false, async () => Number((await get(rowsUrl(src, { $select: "count(*) AS n" }), CountSchema)).body[0].n)),
      ]);
      if (updated.status === "rejected") throw updated.reason;
      if (count.status === "rejected") throw count.reason;
      const meta: DatasetMeta = {};
      if (updated.value !== undefined) meta.updatedAt = new Date(updated.value * 1_000).toISOString();
      if (count.value !== undefined) meta.rowCount = count.value;
      return meta;
    },

    async *fetchRows(s, query) {
      const src = source(s);
      const at: ErrorPlace = { portal: "socrata", endpoint: rowsEndpoint(src) };
      const q = validateRowQuery(query, at);
      const columns = allowedColumns(q.columns, q.blockedFields);
      const where = renderSoqlEquals(q.where);
      const fetchPage = async (offset: number, limit: number): Promise<Page> => {
        const params: Record<string, string> = { $select: [...columns, ":id"].join(",") };
        if (where !== "") params.$where = where;
        Object.assign(params, { $order: ":id", $limit: String(limit), $offset: String(offset) });
        const response = await get(rowsUrl(src, params), RowsSchema);
        const page: Page = {
          rows: response.body.map((r) => toRawRow(r, columns)),
          ids: response.body.map((r) => r[":id"]),
          last: response.body.length < limit,
          attempts: response.attempts,
        };
        if (response.lastModified !== undefined) page.version = response.lastModified;
        return page;
      };
      yield* readPages({
        at,
        pageSize: pageSizeFor(q.pageSize, SOCRATA_PAGE_MAX),
        fetchPage,
        readVersion: async () => {
          const updated = await readRowsUpdatedAt(src);
          return updated === undefined ? undefined : String(updated);
        },
        versionInPages: true,
      });
    },

    async searchAddresses(s, query): Promise<AddressHit[]> {
      const src = source(s);
      const at: ErrorPlace = { portal: "socrata", endpoint: rowsEndpoint(src) };
      const q = validateSearchQuery(query, at);
      if (cleanSearchText(q.text) === "") return [];
      const types = columnTypes(await listColumns(src));
      const missing = missingSearchColumns(q, types);
      if (missing.length > 0) {
        throw new PortalError({ code: "schema-drift", portal: "socrata", endpoint: at.endpoint, columns: missing, attempts: 0, detail: "the dataset's column list lacks a column the search names" });
      }
      const plan = buildSearchPlan(q, types);
      if (plan === undefined) return [];
      const columns = allowedColumns(q.columns, q.blockedFields);
      const list = columns.join(",");
      const response = await get(rowsUrl(src, { $select: list, $where: renderSoqlPlan(plan, types), $group: list, $order: list, $limit: String(q.limit) }), HitsSchema);
      return response.body.map((r) => toRawRow(r, columns));
    },
  };
}
