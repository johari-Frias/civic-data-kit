/**
 * The ArcGIS adapter (design.md, "ArcGIS adapter"). Column lists and the paging limits come from the layer document
 * `{serviceUrl}/{layerId}?f=json` (V35, V38). Rows come from `{serviceUrl}/{layerId}/query`, ordered by the layer's
 * `objectIdField`, without geometry, and paged while `exceededTransferLimit` is true (V33, V39). The dataset version
 * is the layer document's `editingInfo.lastEditDate`. Errors come with HTTP 200 and an `error` object (V40).
 *
 * A layer must state UTC as its date time reference (decisions 15 and 16, requirement 13.4): `null`, which the ArcGIS
 * documentation reads as UTC (V48), or the form read from Detroit's layer document (V47). A missing key, and any other
 * value, fail closed: `fetchRows`, `searchAddresses` and `getDatasetMeta` throw `unsupported`, and `listColumns` still answers.
 */
import { ArcgisSourceSchema, type ArcgisSource, type Column } from "@civic-data-kit/core";
import { z } from "zod";
import { arcgisType } from "./column-types";
import { optionalCount, PortalError } from "./errors";
import { getJson, MetadataCache, type JsonRequest, type JsonResponse, type PortalFailure, type ResolvedContext } from "./http";
import { pageSizeFor, readPages, type Page } from "./paging";
import { allowedColumns, sourceOfForm, toRawRow, validateRowQuery, validateSearchQuery, type ErrorPlace } from "./rows";
import { buildSearchPlan, cleanSearchText, columnTypes, missingSearchColumns, quoteLiteral, type PlanNode } from "./search";
import { PLAIN_IDENTIFIER_RE, type AddressHit, type DatasetMeta, type Equals, type PortalAdapter, type Source } from "./types";

/** The form in which Detroit's layer document states UTC as its date time reference (V47, confirmed in task 8.2). */
export const UTC_TIME_REFERENCE: Readonly<Record<string, unknown>> = Object.freeze({ timeZone: "UTC", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: false });

/** The text of an error whose `outFields` name a field the layer lacks (V40). */
const OUT_FIELDS_INVALID = "'outFields' parameter is invalid";

/** The text of an error about a layer that does not exist (V40). */
const NOT_FOUND = "was not found";

/** A number literal for a row condition on a number column (design.md, "ArcGIS adapter"). */
const NUMBER_LITERAL_RE = /^-?\d+(\.\d+)?$/;

/** The largest number of milliseconds that a JavaScript date can hold. */
const MAX_DATE_MS = 8_640_000_000_000_000;

const UNSUPPORTED_TIME_REFERENCE = "the layer does not state UTC as its date time reference";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const LayerSchema = z.looseObject({
  maxRecordCount: z.int().min(1),
  objectIdField: z.string().regex(PLAIN_IDENTIFIER_RE),
  fields: z.array(z.looseObject({ name: z.string(), type: z.string(), alias: z.string().nullish() })),
  advancedQueryCapabilities: z.looseObject({ supportsPagination: z.boolean().nullish(), supportsDistinct: z.boolean().nullish() }).nullish(),
  editingInfo: z.looseObject({ lastEditDate: z.int().min(0).max(MAX_DATE_MS).nullish() }).nullish(),
});
const CountSchema = z.looseObject({ count: z.int().min(0) });
const HitsSchema = z.looseObject({ features: z.array(z.looseObject({ attributes: z.looseObject({}) })) });

/** A page of rows, with the object ID of each row as a whole number. */
function rowsSchema(objectIdField: string) {
  return z.looseObject({
    features: z.array(z.looseObject({ attributes: z.looseObject({ [objectIdField]: z.int() }) })),
    exceededTransferLimit: z.boolean().nullish(),
  });
}

/**
 * True when a layer document states UTC as its date time reference (decisions 15 and 16): the key is present and its
 * value is `null` (V48) or exactly the form read from Detroit (V47), with no other key. Anything else is false.
 */
export function statesUtc(layer: Readonly<Record<string, unknown>>): boolean {
  if (!Object.hasOwn(layer, "dateFieldsTimeReference")) return false;
  const reference = layer.dateFieldsTimeReference;
  if (reference === null) return true;
  if (!isObject(reference)) return false;
  const keys = Object.keys(reference);
  const expected = Object.keys(UTC_TIME_REFERENCE);
  return keys.length === expected.length && expected.every((k) => Object.hasOwn(reference, k) && reference[k] === UTC_TIME_REFERENCE[k]);
}

/** The code of an ArcGIS error object carried with HTTP 200 (V40), when it is a whole number. */
export function arcgisErrorCode(body: unknown): number | undefined {
  if (!isObject(body) || !isObject(body.error)) return undefined;
  const code = body.error.code;
  return typeof code === "number" && Number.isInteger(code) ? code : undefined;
}

/**
 * ArcGIS's rules for a response that is not retried (V40): an error object whose details say `'outFields' parameter is
 * invalid` is `schema-drift`, without a column name because ArcGIS gives none; one whose details say a layer `was not
 * found` is `not-found`; any other error object is `rejected-query` (`server-error` from HTTP 500 up), including code 400
 * with `messageCode` `GWM_0026` (decision 6). HTTP 404 is `not-found` and other HTTP 4xx are `rejected-query`.
 * The texts are only compared, never copied into an error.
 */
export function arcgisFailure({ status, body }: { status: number; body: unknown }): PortalFailure | undefined {
  const error = isObject(body) && isObject(body.error) ? body.error : undefined;
  if (error !== undefined) {
    const code = arcgisErrorCode(body);
    const failure = (f: PortalFailure): PortalFailure => (code === undefined ? f : { ...f, portalCode: String(code) });
    const details = (Array.isArray(error.details) ? error.details : []).filter((d): d is string => typeof d === "string");
    if (details.some((d) => d.includes(OUT_FIELDS_INVALID))) return failure({ code: "schema-drift" });
    if (details.some((d) => d.includes(NOT_FOUND))) return failure({ code: "not-found" });
    return failure({ code: status >= 500 ? "server-error" : "rejected-query" });
  }
  if (status === 404) return { code: "not-found" };
  if (status >= 400 && status < 500) return { code: "rejected-query" };
  return undefined;
}

/** A search plan as an ArcGIS `where` (design.md, "Search plans"). */
export function renderArcgisPlan(plan: PlanNode, types: Readonly<Record<string, string>>): string {
  switch (plan.op) {
    case "and":
    case "or":
      return `(${plan.nodes.map((n) => renderArcgisPlan(n, types)).join(plan.op === "and" ? " AND " : " OR ")})`;
    case "prefix":
      return `UPPER(${plan.column}) LIKE ${quoteLiteral(`${plan.value}%`)}`;
    case "eq":
      return types[plan.column] === "number" ? `${plan.column} = ${plan.value}` : `UPPER(${plan.column}) = ${quoteLiteral(plan.value)}`;
  }
}

/** Row conditions as an ArcGIS `where`, or why they cannot be sent. */
export type ArcgisConditions =
  /** `1=1` when there are no conditions. */
  | { kind: "where"; where: string }
  /** A value that cannot match a number column: no row can match, so no request is made. */
  | { kind: "cannot-match" }
  /** Columns missing from the layer's field list. */
  | { kind: "missing"; columns: string[] }
  /** Columns of a type that row conditions do not compare: neither text nor number. */
  | { kind: "unsupported-type"; columns: string[] };

/**
 * Row conditions as an ArcGIS `where` (design.md, "ArcGIS adapter"): `{column} = '{value}'` on a text column,
 * `{column} = {value}` on a number column when the value is a number literal, joined with `AND`, and `1=1` for none.
 * `types` maps every field of the layer to its kit type.
 */
export function arcgisConditions(where: readonly Equals[], types: Readonly<Record<string, string>>): ArcgisConditions {
  const missing = [...new Set(where.map((e) => e.column).filter((c) => !Object.hasOwn(types, c)))];
  if (missing.length > 0) return { kind: "missing", columns: missing };
  const unsupported = [...new Set(where.map((e) => e.column).filter((c) => types[c] !== "text" && types[c] !== "number"))];
  if (unsupported.length > 0) return { kind: "unsupported-type", columns: unsupported };
  if (where.some((e) => types[e.column] === "number" && !NUMBER_LITERAL_RE.test(e.value))) return { kind: "cannot-match" };
  if (where.length === 0) return { kind: "where", where: "1=1" };
  return { kind: "where", where: where.map((e) => (types[e.column] === "number" ? `${e.column} = ${e.value}` : `${e.column} = ${quoteLiteral(e.value)}`)).join(" AND ") };
}

/** What the adapter keeps of a layer document. Everything else is discarded. */
interface Layer {
  columns: Column[];
  /** The kit type of every field, the object ID field included. */
  types: Record<string, string>;
  objectIdField: string;
  maxRecordCount: number;
  supportsPagination: boolean;
  supportsDistinct: boolean;
  lastEditDate?: number;
  statesUtc: boolean;
}

function layerEndpoint(s: ArcgisSource): string {
  return `${s.serviceUrl}/${s.layerId}`;
}

function layerUrl(s: ArcgisSource): string {
  return `${layerEndpoint(s)}?${new URLSearchParams({ f: "json" }).toString()}`;
}

function queryEndpoint(s: ArcgisSource): string {
  return `${layerEndpoint(s)}/query`;
}

function queryUrl(s: ArcgisSource, params: Record<string, string>): string {
  return `${queryEndpoint(s)}?${new URLSearchParams(params).toString()}`;
}

/** The ArcGIS adapter for one context. */
export function arcgisAdapter(context: ResolvedContext): PortalAdapter {
  const layers = new MetadataCache<Layer>(context);

  const get = <T>(url: string, schema: z.ZodType<T>): Promise<JsonResponse<T>> => {
    const request: JsonRequest<T> = { portal: "arcgis", url, schema, errorCode: arcgisErrorCode, failure: arcgisFailure };
    return getJson(request, context);
  };

  const source = (s: Source): ArcgisSource => sourceOfForm(ArcgisSourceSchema, s, "arcgis");

  const loadLayer = async (s: ArcgisSource): Promise<Layer> => {
    const body = (await get(layerUrl(s), LayerSchema)).body;
    const types: Record<string, string> = {};
    for (const f of body.fields) Object.defineProperty(types, f.name, { value: arcgisType(f.type), enumerable: true, writable: true, configurable: true });
    const layer: Layer = {
      columns: body.fields
        .filter((f) => f.name !== body.objectIdField)
        .map((f) => ({ fieldName: f.name, name: typeof f.alias === "string" && f.alias.trim() !== "" ? f.alias : f.name, dataTypeName: arcgisType(f.type) })),
      types,
      objectIdField: body.objectIdField,
      maxRecordCount: body.maxRecordCount,
      supportsPagination: body.advancedQueryCapabilities?.supportsPagination === true,
      supportsDistinct: body.advancedQueryCapabilities?.supportsDistinct === true,
      statesUtc: statesUtc(body),
    };
    const lastEditDate = body.editingInfo?.lastEditDate;
    if (lastEditDate !== null && lastEditDate !== undefined) layer.lastEditDate = lastEditDate;
    return layer;
  };

  /** The layer document, kept for the context's time to live. */
  const layerOf = (s: ArcgisSource): Promise<Layer> => layers.get(layerUrl(s), () => loadLayer(s));

  /** The layer document read fresh, and kept for later reads. */
  const freshLayer = async (s: ArcgisSource): Promise<Layer> => {
    const layer = await loadLayer(s);
    layers.set(layerUrl(s), layer);
    return layer;
  };

  const unsupported = (s: ArcgisSource, detail: string): PortalError => new PortalError({ code: "unsupported", portal: "arcgis", endpoint: layerEndpoint(s), attempts: 0, detail });

  const requireUtc = (s: ArcgisSource, layer: Layer): void => {
    if (!layer.statesUtc) throw unsupported(s, UNSUPPORTED_TIME_REFERENCE);
  };

  return {
    async listColumns(s) {
      return (await layerOf(source(s))).columns.map((c) => ({ ...c }));
    },

    async getDatasetMeta(s, options): Promise<DatasetMeta> {
      const src = source(s);
      const layer = await freshLayer(src);
      requireUtc(src, layer);
      // A failed count leaves rowCount out and keeps the update time (C48).
      const count = await optionalCount(options?.rowCount !== false, async () => (await get(queryUrl(src, { where: "1=1", returnCountOnly: "true", f: "json" }), CountSchema)).body.count);
      const meta: DatasetMeta = {};
      if (layer.lastEditDate !== undefined) meta.updatedAt = new Date(layer.lastEditDate).toISOString();
      if (count !== undefined) meta.rowCount = count;
      return meta;
    },

    async *fetchRows(s, query) {
      const src = source(s);
      const at: ErrorPlace = { portal: "arcgis", endpoint: queryEndpoint(src) };
      const q = validateRowQuery(query, at);
      const layer = await layerOf(src);
      requireUtc(src, layer);
      if (!layer.supportsPagination) throw unsupported(src, "the layer does not support pagination (advancedQueryCapabilities.supportsPagination is not true)");
      const conditions = arcgisConditions(q.where, layer.types);
      if (conditions.kind === "missing") {
        throw new PortalError({ code: "schema-drift", portal: "arcgis", endpoint: at.endpoint, columns: conditions.columns, attempts: 0, detail: "the layer's field list lacks a column the row conditions name" });
      }
      if (conditions.kind === "unsupported-type") {
        throw new PortalError({ code: "invalid-query", portal: "arcgis", endpoint: at.endpoint, columns: conditions.columns, attempts: 0, detail: "row conditions compare only text and number columns" });
      }
      // A value that cannot match a number column: no row can match, so no request is made.
      if (conditions.kind === "cannot-match") return;
      const columns = allowedColumns(q.columns, q.blockedFields);
      const oid = layer.objectIdField;
      const outFields = [...new Set([...columns, oid])].join(",");
      const schema = rowsSchema(oid);
      const fetchPage = async (offset: number, size: number): Promise<Page> => {
        const response = await get(
          queryUrl(src, {
            where: conditions.where,
            outFields,
            orderByFields: `${oid} ASC`,
            resultOffset: String(offset),
            resultRecordCount: String(size),
            returnGeometry: "false",
            f: "json",
          }),
          schema,
        );
        const { features, exceededTransferLimit } = response.body;
        return {
          rows: features.map((f) => toRawRow(f.attributes, columns)),
          ids: features.map((f) => f.attributes[oid] as number),
          // `exceededTransferLimit` is true while more rows exist and absent on the last page (V33, V39).
          last: exceededTransferLimit !== true,
          attempts: response.attempts,
        };
      };
      yield* readPages({
        at,
        pageSize: pageSizeFor(q.pageSize, layer.maxRecordCount),
        fetchPage,
        readVersion: async () => {
          const version = (await freshLayer(src)).lastEditDate;
          return version === undefined ? undefined : String(version);
        },
        versionInPages: false,
      });
    },

    async searchAddresses(s, query): Promise<AddressHit[]> {
      const src = source(s);
      const at: ErrorPlace = { portal: "arcgis", endpoint: queryEndpoint(src) };
      const q = validateSearchQuery(query, at);
      if (cleanSearchText(q.text) === "") return [];
      const layer = await layerOf(src);
      requireUtc(src, layer);
      if (!layer.supportsDistinct) throw unsupported(src, "the layer does not support distinct values (advancedQueryCapabilities.supportsDistinct is not true)");
      const types = columnTypes(layer.columns);
      const missing = missingSearchColumns(q, types);
      if (missing.length > 0) {
        throw new PortalError({ code: "schema-drift", portal: "arcgis", endpoint: at.endpoint, columns: missing, attempts: 0, detail: "the layer's field list lacks a column the search names" });
      }
      const plan = buildSearchPlan(q, types);
      if (plan === undefined) return [];
      const columns = allowedColumns(q.columns, q.blockedFields);
      const list = columns.join(",");
      // `resultRecordCount` cannot exceed `maxRecordCount` (V33).
      const limit = Math.min(q.limit, layer.maxRecordCount);
      const response = await get(
        queryUrl(src, {
          where: renderArcgisPlan(plan, types),
          outFields: list,
          returnDistinctValues: "true",
          orderByFields: list,
          resultRecordCount: String(limit),
          returnGeometry: "false",
          f: "json",
        }),
        HitsSchema,
      );
      // A layer without pagination ignores `resultRecordCount` (V33), so the hits are cut to the limit here too.
      return response.body.features.slice(0, q.limit).map((f) => toRawRow(f.attributes, columns));
    },
  };
}
