/**
 * The CKAN adapter (design.md, "CKAN adapter"). Rows come from the DataStore's `datastore_search`, sorted by `_id`,
 * with `fields`, `filters`, `sort`, `limit` and `offset` (V20, V30). Column lists come from the same action's `fields`
 * list. Address search uses `datastore_search_sql` (C20, V21, V28). The dataset version is the resource's
 * `last_modified` from `resource_show`, read as UTC (decision 8, V22). `q` and `full_text` are never used (C19).
 */
import { CkanSourceSchema, type CkanSource, type Column } from "@civic-data-kit/core";
import { z } from "zod";
import { ckanType } from "./column-types";
import { optionalCount, PortalError } from "./errors";
import { getJson, MetadataCache, type JsonRequest, type JsonResponse, type PortalFailure, type ResolvedContext } from "./http";
import { pageSizeFor, readPages, type Page } from "./paging";
import { allowedColumns, sourceOfForm, toRawRow, validateRowQuery, validateSearchQuery, type ErrorPlace } from "./rows";
import { buildSearchPlan, cleanSearchText, columnTypes, missingSearchColumns, quoteLiteral, type PlanNode } from "./search";
import type { AddressHit, DatasetMeta, Equals, PortalAdapter, Source } from "./types";

/** The largest `limit`: the documented upper limit, unless a portal's `rows_max` is lower (V20). */
export const CKAN_PAGE_MAX = 32_000;

/** The row identifier of every DataStore table (V20, V27). */
const ROW_ID = "_id";

/** Fields the DataStore keeps for itself. They are never in a column list. */
const INTERNAL_FIELDS = new Set([ROW_ID, "_full_text"]);

/** The message CKAN gives for a field that does not exist (V31). */
const INVALID_VALUE_RE = /^invalid value "([A-Za-z_][A-Za-z0-9_]{0,99})"$/;

/** `last_modified` as CKAN writes it: no zone, with optional fractions (V24). */
const LAST_MODIFIED_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?$/;

/** Every response must be `{ "success": true, "result": { … } }`. */
const answer = <T extends z.ZodType>(result: T) => z.looseObject({ success: z.literal(true), result });

const FieldsSchema = answer(z.looseObject({ fields: z.array(z.looseObject({ id: z.string(), type: z.string(), info: z.unknown().optional() })) }));
const ResourceSchema = answer(z.looseObject({ last_modified: z.string().nullish() }));
const CountSchema = answer(z.looseObject({ total: z.int().min(0).nullish(), total_was_estimated: z.boolean().nullish() }));
const RowsSchema = answer(z.looseObject({ records: z.array(z.looseObject({ [ROW_ID]: z.int() })), limit: z.int().min(0) }));
const HitsSchema = answer(z.looseObject({ records: z.array(z.looseObject({})) }));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * CKAN's rules for a response that is not retried (V31, and the error objects of the CKAN API guide):
 * a `Validation Error` whose messages read `invalid value "x"` is `schema-drift`, naming `x` when the request named it;
 * another validation error, an `Authorization Error` and HTTP 403 are `rejected-query`; a `Not Found Error` is `not-found`.
 * `named` holds the column names the request sent, so a message is never echoed unless it names one of them.
 */
export function ckanFailure(named: ReadonlySet<string> = new Set()) {
  return ({ status, body }: { status: number; body: unknown }): PortalFailure | undefined => {
    const error = isObject(body) && isObject(body.error) ? body.error : undefined;
    const type = error !== undefined && typeof error.__type === "string" ? error.__type : undefined;
    const failure = (f: PortalFailure): PortalFailure => (type === undefined ? f : { ...f, portalCode: type });
    if (error !== undefined && type === "Validation Error") {
      const messages = Object.entries(error)
        .filter(([key]) => key !== "__type")
        .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
        .filter((m): m is string => typeof m === "string");
      const invalid = messages.map((m) => INVALID_VALUE_RE.exec(m)?.[1]).filter((c): c is string => c !== undefined);
      if (invalid.length === 0) return failure({ code: "rejected-query" });
      const columns = [...new Set(invalid)].filter((c) => named.has(c));
      return failure(columns.length === 0 ? { code: "schema-drift" } : { code: "schema-drift", columns });
    }
    if (type === "Not Found Error") return failure({ code: "not-found" });
    if (type === "Authorization Error" || status === 403) return failure({ code: "rejected-query" });
    return type === undefined ? undefined : failure({ code: status >= 500 ? "server-error" : "rejected-query" });
  };
}

/** A search plan as CKAN SQL (design.md, "Search plans"). Only cleaned search text, which holds no backslash, reaches it. */
export function renderCkanPlan(plan: PlanNode, types: Readonly<Record<string, string>>): string {
  switch (plan.op) {
    case "and":
    case "or":
      return `(${plan.nodes.map((n) => renderCkanPlan(n, types)).join(plan.op === "and" ? " AND " : " OR ")})`;
    case "prefix":
      return `upper("${plan.column}") LIKE ${quoteLiteral(`${plan.value}%`)}`;
    case "eq":
      return types[plan.column] === "number" ? `"${plan.column}" = ${plan.value}` : `upper("${plan.column}") = ${quoteLiteral(plan.value)}`;
  }
}

/**
 * Row conditions as the JSON `filters` parameter: an object from column to value, every value as text (V30).
 * Empty text for no conditions. Undefined when two conditions on one column name different values, so that
 * no row can match. Equal conditions are sent once.
 */
export function ckanFilters(where: readonly Equals[]): string | undefined {
  const values = new Map<string, string>();
  for (const { column, value } of where) {
    const earlier = values.get(column);
    if (earlier !== undefined && earlier !== value) return undefined;
    values.set(column, value);
  }
  return values.size === 0 ? "" : JSON.stringify(Object.fromEntries(values));
}

/**
 * `last_modified` read as UTC (decision 8) and written as an ISO date-time with `Z`, to the millisecond.
 * Undefined unless it is `YYYY-MM-DDTHH:mm:ss` with optional fractions and names a real time.
 */
export function ckanTimeAsUtc(text: string): string | undefined {
  const m = LAST_MODIFIED_RE.exec(text);
  if (m === null) return undefined;
  const ms = `${m[7] ?? ""}000`.slice(0, 3);
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.${ms}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) || date.toISOString() !== iso ? undefined : iso;
}

function actionEndpoint(s: CkanSource, action: string): string {
  return `${s.baseUrl}/api/3/action/${action}`;
}

function actionUrl(s: CkanSource, action: string, params: Record<string, string>): string {
  return `${actionEndpoint(s, action)}?${new URLSearchParams(params).toString()}`;
}

function columnName(field: { id: string; info?: unknown }): string {
  const label = isObject(field.info) ? field.info.label : undefined;
  return typeof label === "string" && label.trim() !== "" ? label : field.id;
}

/** The CKAN adapter for one context. */
export function ckanAdapter(context: ResolvedContext): PortalAdapter {
  const columnLists = new MetadataCache<Column[]>(context);

  const get = <T>(url: string, schema: z.ZodType<T>, named?: ReadonlySet<string>): Promise<JsonResponse<T>> => {
    const request: JsonRequest<T> = { portal: "ckan", url, schema, failure: ckanFailure(named) };
    return getJson(request, context);
  };

  const source = (s: Source): CkanSource => sourceOfForm(CkanSourceSchema, s, "ckan");

  const listColumns = async (s: CkanSource): Promise<Column[]> => {
    const url = actionUrl(s, "datastore_search", { resource_id: s.resourceId, limit: "0" });
    const columns = await columnLists.get(url, async () =>
      (await get(url, FieldsSchema)).body.result.fields
        .filter((f) => !INTERNAL_FIELDS.has(f.id))
        .map((f) => ({ fieldName: f.id, name: columnName(f), dataTypeName: ckanType(f.type) })),
    );
    return columns.map((c) => ({ ...c }));
  };

  /** The resource's `last_modified` as published, read fresh. Undefined when it is empty (it has no default, V22). */
  const readLastModified = async (s: CkanSource): Promise<string | undefined> => {
    const lastModified = (await get(actionUrl(s, "resource_show", { id: s.resourceId }), ResourceSchema)).body.result.last_modified;
    return lastModified === null || lastModified === undefined || lastModified === "" ? undefined : lastModified;
  };

  return {
    listColumns: async (s) => listColumns(source(s)),

    async getDatasetMeta(s, options): Promise<DatasetMeta> {
      const src = source(s);
      /** The exact total; undefined when CKAN gives none or only an estimate. */
      const readTotal = async (): Promise<number | undefined> => {
        const { total, total_was_estimated: estimated } = (await get(actionUrl(src, "datastore_search", { resource_id: src.resourceId, limit: "0", fields: ROW_ID }), CountSchema)).body.result;
        return total !== null && total !== undefined && estimated !== true ? total : undefined;
      };
      // Each request settles on its own, so a failed count never drops the update time (C48).
      const [lastModified, count] = await Promise.allSettled([readLastModified(src), optionalCount(options?.rowCount !== false, readTotal)]);
      if (lastModified.status === "rejected") throw lastModified.reason;
      if (count.status === "rejected") throw count.reason;
      const meta: DatasetMeta = {};
      const updatedAt = lastModified.value === undefined ? undefined : ckanTimeAsUtc(lastModified.value);
      if (updatedAt !== undefined) meta.updatedAt = updatedAt;
      if (count.value !== undefined) meta.rowCount = count.value;
      return meta;
    },

    async *fetchRows(s, query) {
      const src = source(s);
      const at: ErrorPlace = { portal: "ckan", endpoint: actionEndpoint(src, "datastore_search") };
      const q = validateRowQuery(query, at);
      const columns = allowedColumns(q.columns, q.blockedFields);
      const filters = ckanFilters(q.where);
      // Two conditions on one column with different values: no row can match, so no request is made.
      if (filters === undefined) return;
      const fields = [...new Set([...columns, ROW_ID])];
      const named = new Set(fields);
      const fetchPage = async (offset: number, limit: number): Promise<Page> => {
        const params: Record<string, string> = { resource_id: src.resourceId, fields: fields.join(",") };
        if (filters !== "") params.filters = filters;
        Object.assign(params, { sort: ROW_ID, limit: String(limit), offset: String(offset), include_total: "false" });
        const response = await get(actionUrl(src, "datastore_search", params), RowsSchema, named);
        const { records, limit: applied } = response.body.result;
        return {
          rows: records.map((r) => toRawRow(r, columns)),
          ids: records.map((r) => r[ROW_ID]),
          // The response's `limit` is the limit CKAN applied, which may be lower than asked (V20, V30).
          last: records.length < applied,
          attempts: response.attempts,
        };
      };
      yield* readPages({
        at,
        pageSize: pageSizeFor(q.pageSize, CKAN_PAGE_MAX),
        fetchPage,
        readVersion: () => readLastModified(src),
        versionInPages: false,
      });
    },

    async searchAddresses(s, query): Promise<AddressHit[]> {
      const src = source(s);
      const at: ErrorPlace = { portal: "ckan", endpoint: actionEndpoint(src, "datastore_search_sql") };
      const q = validateSearchQuery(query, at);
      if (cleanSearchText(q.text) === "") return [];
      const types = columnTypes(await listColumns(src));
      const missing = missingSearchColumns(q, types);
      if (missing.length > 0) {
        throw new PortalError({ code: "schema-drift", portal: "ckan", endpoint: at.endpoint, columns: missing, attempts: 0, detail: "the dataset's column list lacks a column the search names" });
      }
      const plan = buildSearchPlan(q, types);
      if (plan === undefined) return [];
      const columns = allowedColumns(q.columns, q.blockedFields);
      const list = columns.map((c) => `"${c}"`).join(", ");
      const sql = `SELECT DISTINCT ${list} FROM "${src.resourceId}" WHERE ${renderCkanPlan(plan, types)} ORDER BY ${list} LIMIT ${q.limit}`;
      const response = await get(actionUrl(src, "datastore_search_sql", { sql }), HitsSchema, new Set(columns));
      return response.body.result.records.map((r) => toRawRow(r, columns));
    },
  };
}
