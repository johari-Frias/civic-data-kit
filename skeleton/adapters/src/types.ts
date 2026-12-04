import { z } from "zod";
import type { Column, Mapping, RawRow } from "@civic-data-kit/core";
import type { RetryPolicy } from "./http";

/** The mapping's source block (C18). */
export type Source = Mapping["source"];

/** The portal types: socrata, ckan and arcgis. */
export type PortalType = Source["portal"];

/** A plain identifier: letters, digits and underscores, not starting with a digit (decision 14). */
export const PLAIN_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** U+0000 to U+001F and U+007F. */
const CONTROL_RE = /[\u0000-\u001F\u007F]/;

/** The largest page an adapter may be asked for, before the portal's own cap. */
export const MAX_PAGE_SIZE = 50_000;
/** The page size when a query gives none. */
export const DEFAULT_PAGE_SIZE = 1_000;
/** The most search hits one query may ask for. */
export const MAX_SEARCH_LIMIT = 50;
/** The longest `Equals` value, in characters. */
export const MAX_EQUALS_LENGTH = 200;

/** A column name that the adapters may place in a request. */
export const ColumnNameSchema = z.string({ message: "must be a column name" }).regex(PLAIN_IDENTIFIER_RE, {
  message: "is not a plain identifier (letters, digits and underscores, not starting with a digit)",
});

const ColumnListSchema = z
  .array(ColumnNameSchema, { message: "must be a list of column names" })
  .min(1, { message: "must name at least one column" })
  .refine((columns) => new Set(columns).size === columns.length, { message: "must not name a column twice" });

/** Messages about a value never repeat the value: it comes from data. */
export const EqualsSchema = z.strictObject({
  column: ColumnNameSchema,
  value: z
    .string({ message: "must be text" })
    .refine((v) => [...v].length <= MAX_EQUALS_LENGTH, { message: `must have at most ${MAX_EQUALS_LENGTH} characters` })
    .refine((v) => !CONTROL_RE.test(v), { message: "must not hold control characters" }),
});

/** One condition: the column's value equals `value`. */
export type Equals = z.infer<typeof EqualsSchema>;

/** A field reference whose columns are plain identifiers. */
export const PlainFieldRefSchema = z.union([
  ColumnNameSchema,
  z.strictObject({ join: z.array(ColumnNameSchema).min(2, { message: "a join needs at least two columns" }), separator: z.string() }),
  z.strictObject({ first: z.array(ColumnNameSchema).min(2, { message: "a first-of list needs at least two columns" }) }),
]);

export const RowQuerySchema = z.strictObject({
  /** The columns to return: `requestedColumns(mapping)`. */
  columns: ColumnListSchema,
  /** The mapping's blocked fields. */
  blockedFields: z.array(z.string()),
  /** Every condition must hold. `[]` means every row. */
  where: z.array(EqualsSchema),
  /** Rows per request, 1 to 50 000. Default 1 000. Capped at the portal's maximum. */
  pageSize: z
    .int({ message: "must be a whole number" })
    .min(1, { message: "must be at least 1" })
    .max(MAX_PAGE_SIZE, { message: `must be at most ${MAX_PAGE_SIZE}` })
    .optional(),
});

export type RowQuery = z.infer<typeof RowQuerySchema>;

export const SearchQuerySchema = z.strictObject({
  /** What the user typed. It is cleaned before use and never placed in a message. */
  text: z.string({ message: "must be text" }),
  /** 1 to 50. */
  limit: z
    .int({ message: "must be a whole number" })
    .min(1, { message: "must be at least 1" })
    .max(MAX_SEARCH_LIMIT, { message: `must be at most ${MAX_SEARCH_LIMIT}` }),
  /** The place columns to return: `placeColumns(mapping)`. */
  columns: ColumnListSchema,
  blockedFields: z.array(z.string()),
  /** `fields.address`. */
  address: PlainFieldRefSchema.optional(),
  /** `fields.tradeName`, business datasets only. */
  tradeName: PlainFieldRefSchema.optional(),
});

export type SearchQuery = z.infer<typeof SearchQuerySchema>;

/** One distinct combination of the search query's columns that matched. */
export type AddressHit = RawRow;

export interface DatasetMeta {
  /** ISO 8601 date-time with an offset. Absent when the portal does not publish it. */
  updatedAt?: string;
  /**
   * The exact row count. Absent when the portal reports only an estimate, when the count was not asked for, or when
   * the count request failed (C48).
   */
  rowCount?: number;
}

/** What `getDatasetMeta` reads besides the update time (C48). */
export interface DatasetMetaOptions {
  /**
   * Read the exact row count too, with its own full-table request. Default true. With false, no count request is made
   * and `rowCount` is absent. The live driver asks with false: it never uses the count.
   */
  rowCount?: boolean;
}

export interface PortalAdapter {
  listColumns(source: Source): Promise<Column[]>;
  /**
   * The update time, and the row count unless `options.rowCount` is false. A failed update-time request rejects; a
   * failed count request only leaves `rowCount` out (C48).
   */
  getDatasetMeta(source: Source, options?: DatasetMetaOptions): Promise<DatasetMeta>;
  /** One array per page. */
  fetchRows(source: Source, query: RowQuery): AsyncIterable<RawRow[]>;
  searchAddresses(source: Source, query: SearchQuery): Promise<AddressHit[]>;
}

export interface AdapterContext {
  /** Default: `globalThis.fetch`. */
  fetch?: typeof fetch;
  /** Default: `INTERACTIVE_RETRY`. */
  retry?: RetryPolicy;
  /** From the deployment, never from a mapping. Sent only as `X-App-Token` to Socrata. */
  socrataAppToken?: string;
  /** How long metadata documents are kept. Default: 900 000 (15 minutes). */
  metadataTtlMs?: number;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  /** In [0, 1), for jitter. */
  random?: () => number;
}
