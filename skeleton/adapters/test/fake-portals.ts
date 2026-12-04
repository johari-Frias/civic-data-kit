/**
 * In-memory Socrata, CKAN and ArcGIS portals for the property tests (design.md, "Testing strategy").
 *
 * Each fake serves one logical table as its real portal would, from the verified facts:
 * - Socrata sends every value as text and leaves empty values out (V18). Its pages are ordered by `:id` (V2).
 *   A page with fewer rows than `$limit` is the last. The version is the `Last-Modified` header (V4, V10) and
 *   `rowsUpdatedAt` (V11). A `$limit` above the page cap (50 000, V1, V3) is refused.
 * - CKAN sends typed JSON with `null` (V20, V30), and dates in the forms read live from Boston (V32, decision 19).
 *   It sorts by `_id`, cuts `limit` to `rows_max` (32 000 by default) and reports the limit it applied (V20, V30).
 *   The version is `resource_show` `last_modified` (V24).
 * - ArcGIS sends strings, numbers, `YYYY-MM-DD` for date-only fields and milliseconds for dates (V34, V39). It cuts
 *   `resultRecordCount` to `maxRecordCount` and sets `exceededTransferLimit: true` while more rows exist (V33, V39).
 *   Errors come with HTTP 200 and an `error` object (V40). The version is `editingInfo.lastEditDate` (V38). The layer
 *   states UTC as its date time reference in the form read from the live Detroit layer document (V47), and can leave
 *   it out or state another.
 *
 * Choices that no verified fact fixes are marked "fake:". They are never facts about a portal.
 *
 * Each fake parses requests with the dialect parsers, evaluates search plans with `evaluatePlan`, carries a dataset
 * version that changes with every change to its table, and can inject status codes, `Retry-After` headers, malformed
 * bodies, repeated rows and changes between requests. A request that breaks the kit's rules (a full-text search,
 * a request for all columns or for geometry, a page above the cap, a query the dialect parser refuses, an unknown
 * parameter) is answered as the portal would answer it and is recorded as a violation, which fails the test when it
 * ends. Create fakes inside a test.
 */
import { onTestFinished } from "vitest";
import { evaluatePlan, type PlanNode } from "../src/search";
import type { PortalType, Source } from "../src/types";
import { parseArcgisEquals, parseArcgisPlan, parseCkanSql, parseSoqlEquals, parseSoqlPlan, type ArcgisEquals } from "./dialects";

// ---------------------------------------------------------------- the logical table

export type LogicalKind = "text" | "number" | "date";

export interface LogicalColumn {
  name: string;
  kind: LogicalKind;
  /** The display name. Default: the column name. */
  label?: string;
  /** Numbers: whole numbers only. Chooses CKAN `int` or `numeric`, and ArcGIS `esriFieldTypeInteger` or `esriFieldTypeDouble`. */
  integer?: boolean;
  /** Dates on ArcGIS. Default `esriFieldTypeDate`. */
  arcgisDate?: "esriFieldTypeDate" | "esriFieldTypeDateOnly";
  /**
   * Dates on CKAN, in the two forms read live from Boston (V32, decision 19): `wall`, a time without a zone such as
   * `2026-11-19 14:25:05`, or `utc`, a UTC time with `+00` such as `2018-03-20 14:54:25+00`. Default `wall`.
   */
  ckanDate?: "wall" | "utc";
}

/**
 * Text, a finite number, or for a date column a wall-clock time `YYYY-MM-DDTHH:mm:ss` in the table's time zone.
 * `null`, or a missing key, is an empty value.
 */
export type LogicalValue = string | number | null;
export type LogicalRow = Record<string, LogicalValue>;

export interface LogicalTable {
  /** The city time zone. Date values are wall-clock times in it. */
  timezone: string;
  columns: LogicalColumn[];
  rows: LogicalRow[];
}

/** The same landing page for every fake, so that mappings that differ only in `source` give the same records. */
export const FAKE_LANDING_URL = "https://data.example.org/d/things";

export const FAKE_SOURCES = {
  socrata: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: FAKE_LANDING_URL },
  ckan: { portal: "ckan", baseUrl: "https://ckan.example.org", resourceId: "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0", landingUrl: FAKE_LANDING_URL },
  arcgis: { portal: "arcgis", serviceUrl: "https://services.example.org/arcgis/rest/services/things/FeatureServer", layerId: 0, landingUrl: FAKE_LANDING_URL },
} as const satisfies { [P in PortalType]: Extract<Source, { portal: P }> };

/** The date time reference of the live Detroit Blight Tickets layer, read on 2026-11-24 (V47). */
export const DETROIT_UTC_TIME_REFERENCE = { timeZone: "UTC", timeZoneIANA: "Etc/UTC", respectsDaylightSaving: false } as const;

/** The kit type of a logical column (C21). */
export function kitTypeOf(column: LogicalColumn): string {
  return column.kind === "text" ? "text" : column.kind === "number" ? "number" : "calendar_date";
}

function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(instant / 1_000) * 1_000;
}

/**
 * Milliseconds since 1970 of a wall-clock time in a time zone. Exact outside a daylight-saving change;
 * the generators use times from 09:00 to 17:59, when no zone they use changes its clocks.
 */
export function wallTimeToUtc(wall: string, timeZone: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(wall);
  if (m === null) throw new Error(`not a wall-clock time: ${wall}`);
  const guess = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  const first = guess - zoneOffsetMs(guess, timeZone);
  return guess - zoneOffsetMs(first, timeZone);
}

type Encoded = string | number | null;

/** Socrata: every value as text; undefined means the key is left out (V18). Dates as floating timestamps. */
export function encodeSocrata(column: LogicalColumn, value: LogicalValue | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (column.kind === "date") return `${String(value)}.000`;
  return String(value);
}

/**
 * CKAN: typed JSON with null (V20). Dates are written in the forms read live from Boston (V32, decision 19):
 * `YYYY-MM-DD HH:mm:ss` for `wall`, and the UTC time as `YYYY-MM-DD HH:mm:ss+00` for `utc`. No CKAN portal was seen
 * to return another form (V49). fake: a `wall` value is the wall-clock time in the table's time zone; which zone
 * Boston's times without a zone are in was not verified.
 */
export function encodeCkan(column: LogicalColumn, value: LogicalValue | undefined, timeZone: string): Encoded {
  if (value === null || value === undefined) return null;
  if (column.kind === "number") return Number(value);
  if (column.kind === "date") {
    const wall = String(value);
    if (column.ckanDate === "utc") {
      const iso = new Date(wallTimeToUtc(wall, timeZone)).toISOString();
      return `${iso.slice(0, 10)} ${iso.slice(11, 19)}+00`;
    }
    return `${wall.slice(0, 10)} ${wall.slice(11, 19)}`;
  }
  return String(value);
}

/** ArcGIS: strings, numbers, `YYYY-MM-DD` for date-only fields and milliseconds in UTC for dates (V34, V39). */
export function encodeArcgis(column: LogicalColumn, value: LogicalValue | undefined, timeZone: string): Encoded {
  if (value === null || value === undefined) return null;
  if (column.kind === "number") return Number(value);
  if (column.kind === "date") return column.arcgisDate === "esriFieldTypeDateOnly" ? String(value).slice(0, 10) : wallTimeToUtc(String(value), timeZone);
  return String(value);
}

// ---------------------------------------------------------------- shared machinery

export interface StoredRow {
  /** The row's place in identifier order. Socrata's `:id` is built from it; CKAN's `_id` and the ArcGIS object ID equal it. */
  key: number;
  values: LogicalRow;
}

/** The fake's table. Every change raises the dataset version by one. */
export class FakeTable {
  readonly columns: LogicalColumn[];
  readonly timezone: string;
  private stored: StoredRow[];
  version = 1;

  constructor(table: LogicalTable) {
    this.columns = table.columns;
    this.timezone = table.timezone;
    this.stored = table.rows.map((values, i) => ({ key: i + 1, values: { ...values } }));
  }

  rows(): readonly StoredRow[] {
    return this.stored;
  }

  column(name: string): LogicalColumn | undefined {
    return this.columns.find((c) => c.name === name);
  }

  /** Adds a row. Without `key` it goes last. A key below existing ones moves every later row down one place. */
  insert(values: LogicalRow, key?: number): number {
    const k = key ?? this.stored.reduce((max, r) => Math.max(max, r.key), 0) + 1;
    if (this.stored.some((r) => r.key === k)) throw new Error(`fake table: key ${k} is taken`);
    this.stored = [...this.stored, { key: k, values: { ...values } }].sort((a, b) => a.key - b.key);
    this.version += 1;
    return k;
  }

  remove(key: number): void {
    this.stored = this.stored.filter((r) => r.key !== key);
    this.version += 1;
  }

  update(key: number, values: LogicalRow): void {
    this.stored = this.stored.map((r) => (r.key === key ? { key, values: { ...r.values, ...values } } : r));
    this.version += 1;
  }
}

export interface FakeRequest {
  /** 1 for the first request. */
  n: number;
  method: string;
  url: URL;
  /** What the request asks for, for example `socrata:rows` or `arcgis:layer`. */
  kind: string;
  token?: string;
}

export type Injection =
  /** Answer with this status, headers and body instead. `text` is sent as it is, `body` as JSON. */
  | { status: number; headers?: Record<string, string>; body?: unknown; text?: string }
  /** Answer 200 with a body that is not JSON. */
  | { malformed: true }
  /** Serve a page request as if its offset were `offset + shift`. A negative shift repeats rows of the previous page. */
  | { shift: number }
  /** Serve a page that repeats its first row at its end. */
  | { repeatInPage: true };

export interface FakeOptions {
  table: LogicalTable;
  /** Called before each request is answered. It may change the table, which changes the dataset version. */
  beforeRequest?: (request: FakeRequest, table: FakeTable) => void;
  /** Replaces or alters the answer to a request. */
  inject?: (request: FakeRequest, table: FakeTable) => Injection | undefined;
  /** Fail the test when it ends if a violation was recorded. Default true. Turn off only to test the fakes themselves. */
  failTest?: boolean;
}

export interface FakePortal {
  portal: PortalType;
  source: Source;
  fetch: typeof fetch;
  table: FakeTable;
  requests: FakeRequest[];
  /** Requests that broke the kit's rules. Each names the request and the rule. */
  violations: string[];
  /** The kit type of each column, as the adapter's column list should give it. */
  kitTypes: Record<string, string>;
  /** The portal's row identifier: `:id`, `_id` or the layer's object ID field. */
  rowIdentifier: string;
}

interface Answer {
  status: number;
  headers?: Record<string, string>;
  /** A JSON body. */
  body?: unknown;
  /** A raw body, sent instead of `body`. */
  text?: string;
}

/** Thrown by a handler to send an answer at once. */
class Reply extends Error {
  constructor(readonly answer: Answer) {
    super("reply");
  }
}

/** What a handler gets for one request. */
interface Exchange {
  request: FakeRequest;
  params: URLSearchParams;
  table: FakeTable;
  injection: Injection | undefined;
  /** Records a broken rule; the handler goes on and answers as the portal would. */
  violation(rule: string): void;
}

function toResponse(answer: Answer): Response {
  const headers = new Headers({ "access-control-allow-origin": "*", ...(answer.headers ?? {}) });
  if (!headers.has("content-type")) headers.set("content-type", answer.text !== undefined ? "text/html" : "application/json");
  return new Response(answer.text ?? JSON.stringify(answer.body ?? null), { status: answer.status, headers });
}

function makePortal(
  portal: PortalType,
  source: Source,
  options: FakeOptions,
  rowIdentifier: string,
  kindOf: (url: URL) => string,
  handle: (exchange: Exchange) => Answer,
): FakePortal {
  const table = new FakeTable(options.table);
  const kitTypes = Object.fromEntries(table.columns.map((c) => [c.name, kitTypeOf(c)]));
  const state: FakePortal = { portal, source, fetch: undefined as unknown as typeof fetch, table, requests: [], violations: [], kitTypes, rowIdentifier };
  state.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init?.method ?? "GET").toUpperCase();
    const token = new Headers(init?.headers).get("x-app-token") ?? undefined;
    const request: FakeRequest = { n: state.requests.length + 1, method, url, kind: kindOf(url) };
    if (token !== undefined) request.token = token;
    state.requests.push(request);
    const violation = (rule: string): void => {
      state.violations.push(`${request.kind} (request ${request.n}): ${rule}`);
    };
    if (method !== "GET") violation(`uses ${method}, not GET`);
    for (const name of url.searchParams.keys()) if (/token/i.test(name)) violation(`carries the token parameter ${name}`);
    for (const name of new Set(url.searchParams.keys())) if (url.searchParams.getAll(name).length > 1) violation(`repeats the parameter ${name}`);
    options.beforeRequest?.(request, table);
    const injection = options.inject?.(request, table);
    if (injection !== undefined && "status" in injection) {
      const answer: Answer = { status: injection.status };
      if (injection.headers !== undefined) answer.headers = injection.headers;
      if (injection.text !== undefined) answer.text = injection.text;
      else answer.body = injection.body ?? null;
      return toResponse(answer);
    }
    if (injection !== undefined && "malformed" in injection) return toResponse({ status: 200, text: "<html><body>fake: the service is busy</body></html>" });
    try {
      return toResponse(handle({ request, params: url.searchParams, table, injection, violation }));
    } catch (error) {
      if (error instanceof Reply) return toResponse(error.answer);
      throw error;
    }
  }) as typeof fetch;
  if (options.failTest !== false) {
    onTestFinished(() => {
      if (state.violations.length > 0) throw new Error(`the fake ${portal} portal recorded ${state.violations.length} violation(s):\n${state.violations.join("\n")}`);
    });
  }
  return state;
}

function compareEncoded(a: Encoded | undefined, b: Encoded | undefined): number {
  const rank = (v: Encoded | undefined): number => (v === null || v === undefined ? 0 : typeof v === "number" ? 1 : 2);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  return 0;
}

/** Distinct combinations of `columns`, sorted by them. */
function distinctSorted<T extends Record<string, Encoded | undefined>>(rows: readonly T[], columns: readonly string[]): T[] {
  const seen = new Map<string, T>();
  for (const row of rows) {
    const key = JSON.stringify(columns.map((c) => row[c] ?? null));
    if (!seen.has(key)) seen.set(key, row);
  }
  return [...seen.values()].sort((a, b) => {
    for (const c of columns) {
      const d = compareEncoded(a[c], b[c]);
      if (d !== 0) return d;
    }
    return 0;
  });
}

function list(text: string | null): string[] {
  return text === null ? [] : text.split(",").map((s) => s.trim());
}

function wholeNumber(text: string | null, fallback: number): number | undefined {
  if (text === null) return fallback;
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

/** Records a rule for each parameter outside `allowed`, and a special rule for each one in `forbidden`. */
function checkParameters(x: Exchange, allowed: readonly string[], forbidden: Readonly<Record<string, string>> = {}): void {
  for (const name of new Set(x.params.keys())) {
    const why = forbidden[name];
    if (why !== undefined) x.violation(why);
    // A token parameter is already recorded for every request.
    else if (!allowed.includes(name) && !/token/i.test(name)) x.violation(`uses the parameter ${name}, which the kit never sends here`);
  }
}

/** Cuts the page at `offset`, applying a shift or repetition injection. */
function cutPage<T>(rows: readonly T[], offset: number, size: number, injection: Injection | undefined): T[] {
  const shift = injection !== undefined && "shift" in injection ? injection.shift : 0;
  const start = Math.max(0, offset + shift);
  const page = rows.slice(start, start + size);
  if (injection !== undefined && "repeatInPage" in injection && page.length > 0) page.push(page[0] as T);
  return page;
}

/** The columns a plan names. */
export function planColumns(plan: PlanNode): string[] {
  return plan.op === "and" || plan.op === "or" ? [...new Set(plan.nodes.flatMap(planColumns))] : [plan.column];
}

/** fake: the base update time, 2026-11-23T23:00:00Z. Each version adds one second. */
const BASE_MS = Date.UTC(2026, 10, 23, 23, 0, 0);
const versionMs = (table: FakeTable): number => BASE_MS + table.version * 1_000;

/** The update time every fake publishes for its table's current version, as `getDatasetMeta` should give it. */
export const fakeUpdatedAt = (table: FakeTable): string => new Date(versionMs(table)).toISOString();

const NUMERIC_RE = /^-?\d+(\.\d+)?$/;

// ---------------------------------------------------------------- Socrata

export interface SocrataFakeOptions extends FakeOptions {
  /** The most rows a page may ask for. Default 50 000 (V1, V3). */
  pageCap?: number;
  /** Leave out `Last-Modified` on the responses for which this is true. */
  omitLastModified?: (request: FakeRequest) => boolean;
}

/** fake: Socrata row identifiers are opaque text; this fixed-width form sorts in key order. */
export function socrataRowId(key: number): string {
  return `row-${key.toString(36).padStart(6, "0")}`;
}

export function fakeSocrata(options: SocrataFakeOptions): FakePortal {
  const source = FAKE_SOURCES.socrata;
  const cap = options.pageCap ?? 50_000;
  const kindOf = (url: URL): string => {
    if (url.pathname === `/api/views/${source.id}/columns.json`) return "socrata:columns";
    if (url.pathname === `/api/views/${source.id}.json`) return "socrata:view";
    if (url.pathname === `/resource/${source.id}.json`) {
      if (url.searchParams.get("$select") === "count(*) AS n") return "socrata:count";
      return url.searchParams.has("$group") ? "socrata:search" : "socrata:rows";
    }
    return "socrata:unknown";
  };
  return makePortal("socrata", source, options, ":id", kindOf, (x) => {
    const { table, params: p, request } = x;
    const headers = (): Record<string, string> => (options.omitLastModified?.(request) === true ? {} : { "last-modified": new Date(versionMs(table)).toUTCString() });
    // V17: an unknown column gives HTTP 400 with this error code.
    const noSuchColumn = (column: string): Reply => new Reply({ status: 400, body: { errorCode: "query.soql.no-such-column", data: { column } } });
    const badRequest = (rule: string): Reply => {
      x.violation(rule);
      return new Reply({ status: 400, body: { message: `fake: ${rule}` } });
    };
    const kitTypes = Object.fromEntries(table.columns.map((c) => [c.name, kitTypeOf(c)]));
    const all = [...table.columns.map((c) => c.name)];
    const encode = (row: StoredRow, columns: readonly string[]): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const name of columns) {
        if (name === ":id") out[":id"] = socrataRowId(row.key);
        else {
          const v = encodeSocrata(table.column(name) as LogicalColumn, row.values[name]);
          if (v !== undefined) out[name] = v;
        }
      }
      return out;
    };
    const columnDocs = () =>
      table.columns.map((c) => {
        const values = table
          .rows()
          .map((r) => encodeSocrata(c, r.values[c.name]))
          .filter((v): v is string => v !== undefined);
        const counts = new Map<string, number>();
        for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
        const sorted = [...values].sort();
        return {
          fieldName: c.name,
          name: c.label ?? c.name,
          dataTypeName: kitTypeOf(c),
          // V12: every column carries its most common values, blocked ones too.
          cachedContents: { top: [...counts.entries()].slice(0, 20).map(([item, count]) => ({ item, count })), largest: sorted[sorted.length - 1] ?? null, smallest: sorted[0] ?? null },
        };
      });

    switch (request.kind) {
      case "socrata:columns":
        checkParameters(x, []);
        return { status: 200, body: columnDocs() };
      case "socrata:view":
        checkParameters(x, []);
        // V12: the view document carries owner, tableAuthor and columns. fake: their contents.
        return {
          status: 200,
          body: {
            id: source.id,
            name: "Things",
            rowsUpdatedAt: versionMs(table) / 1_000,
            owner: { id: "abcd-0001", displayName: "Owner Person" },
            tableAuthor: { id: "abcd-0002", displayName: "Author Person" },
            columns: columnDocs(),
          },
        };
      case "socrata:unknown":
        // V17: an unknown dataset gives HTTP 404 with this code.
        return { status: 404, body: { code: "dataset.missing", error: true, message: "fake: not found" } };
      default:
        break;
    }

    checkParameters(x, ["$select", "$where", "$order", "$group", "$limit", "$offset"], { $q: "uses $q, a full-text search across all columns (C19)" });
    const known = (c: string): boolean => c === ":id" || table.column(c) !== undefined;
    const where = p.get("$where");
    const equalsOf = (): Array<{ column: string; value: string }> => {
      if (where === null) return [];
      const parsed = parseSoqlEquals(where);
      if (!parsed.ok) throw badRequest(`$where does not parse as row conditions: ${parsed.error}`);
      for (const e of parsed.value) if (!known(e.column)) throw noSuchColumn(e.column);
      return parsed.value;
    };
    const matches = (row: StoredRow, conditions: ReadonlyArray<{ column: string; value: string }>): boolean =>
      conditions.every(({ column, value }) => {
        const c = table.column(column) as LogicalColumn;
        const v = row.values[column];
        if (v === null || v === undefined) return false;
        // Socrata compares text with case (V13). A quoted value on a number column compares as a number (V19).
        if (c.kind === "number") return NUMERIC_RE.test(value) && Number(value) === Number(v);
        return encodeSocrata(c, v) === value;
      });

    if (request.kind === "socrata:count") {
      const conditions = equalsOf();
      return { status: 200, headers: headers(), body: [{ n: String(table.rows().filter((r) => matches(r, conditions)).length) }] };
    }

    if (!p.has("$select")) x.violation("asks for all columns: $select is missing (requirement 3.1)");
    const select = p.has("$select") ? list(p.get("$select")) : [...all, ":id"];
    for (const c of select) if (!known(c)) throw noSuchColumn(c);
    const limit = wholeNumber(p.get("$limit"), 1_000);
    const offset = wholeNumber(p.get("$offset"), 0);
    if (limit === undefined || offset === undefined) throw badRequest("$limit and $offset must be whole numbers");
    if (limit > cap) throw badRequest(`asks for ${limit} rows, more than the page cap of ${cap}`);

    if (request.kind === "socrata:search") {
      const group = list(p.get("$group"));
      const order = list(p.get("$order"));
      if (JSON.stringify(group) !== JSON.stringify(select) || JSON.stringify(order) !== JSON.stringify(select)) throw badRequest("a search must select, group and order by the same columns");
      if (where === null) throw badRequest("a search must have a $where");
      const syntax = parseSoqlPlan(where);
      if (!syntax.ok) throw badRequest(`$where does not parse as a search plan: ${syntax.error}`);
      for (const c of planColumns(syntax.value)) if (!known(c)) throw noSuchColumn(c);
      const typed = parseSoqlPlan(where, kitTypes);
      if (!typed.ok) throw badRequest(`the search plan does not suit the column types: ${typed.error}`);
      const projected = table
        .rows()
        .map((r) => encode(r, all))
        .filter((row) => evaluatePlan(syntax.value, row, kitTypes))
        .map((row) => {
          const out: Record<string, string> = {};
          for (const c of select) if (row[c] !== undefined) out[c] = row[c] as string;
          return out;
        });
      return { status: 200, headers: headers(), body: distinctSorted(projected, select).slice(offset, offset + limit) };
    }

    // Row reads.
    if (p.get("$order") !== ":id") x.violation("pages must be ordered by :id (V2)");
    const conditions = equalsOf();
    const page = cutPage(
      table.rows().filter((r) => matches(r, conditions)),
      offset,
      limit,
      x.injection,
    );
    return { status: 200, headers: headers(), body: page.map((r) => encode(r, select)) };
  });
}

// ---------------------------------------------------------------- CKAN

export interface CkanFakeOptions extends FakeOptions {
  /** `ckan.datastore.search.rows_max`. Default 32 000 (V20). */
  rowsMax?: number;
  /** Report the total as an estimate (V20). */
  totalWasEstimated?: boolean;
  /** Leave `last_modified` empty: it has no default (V22). */
  noLastModified?: boolean;
}

export function fakeCkan(options: CkanFakeOptions): FakePortal {
  const source = FAKE_SOURCES.ckan;
  const rowsMax = options.rowsMax ?? 32_000;
  const actionOf = (url: URL): string => url.pathname.replace(/^\/api\/3\/action\//, "");
  const kindOf = (url: URL): string => {
    const action = actionOf(url);
    if (action === "datastore_search") return url.searchParams.get("limit") === "0" ? "ckan:fields" : "ckan:rows";
    if (action === "datastore_search_sql") return "ckan:search";
    if (action === "resource_show") return "ckan:resource";
    return "ckan:unknown";
  };
  return makePortal("ckan", source, options, "_id", kindOf, (x) => {
    const { table, params: p, request } = x;
    const action = actionOf(request.url);
    const help = `${source.baseUrl}/api/3/action/help_show?name=${action}`;
    // V31: an unknown resource gives HTTP 404 with this type. fake: the message.
    const notFound = (): Reply => new Reply({ status: 404, body: { help, success: false, error: { __type: "Not Found Error", message: "fake: not found" } } });
    // V31: a validation error gives HTTP 409 with this shape.
    const invalid = (key: string, messages: string[]): Reply => new Reply({ status: 409, body: { help, success: false, error: { [key]: messages, __type: "Validation Error" } } });
    const badRequest = (rule: string): Reply => {
      x.violation(rule);
      return invalid("query", [`fake: ${rule}`]);
    };
    // fake: date columns are typed `timestamp`, so that the three fakes list the same kit types (C21). Boston publishes
    // its dates in `text` columns (V27, V32); only the value forms of decision 19 come from Boston.
    const ckanType = (c: LogicalColumn): string => (c.kind === "text" ? "text" : c.kind === "number" ? (c.integer === true ? "int" : "numeric") : "timestamp");
    const fieldDoc = (name: string): Record<string, unknown> => {
      if (name === "_id") return { id: "_id", type: "int" };
      const c = table.column(name) as LogicalColumn;
      const doc: Record<string, unknown> = { id: c.name, type: ckanType(c) };
      // fake: `info` holds the data dictionary; the adapter reads only `label`.
      if (c.label !== undefined) doc.info = { label: c.label, notes: "" };
      return doc;
    };
    const encode = (row: StoredRow, fields: readonly string[]): Record<string, Encoded> =>
      Object.fromEntries(fields.map((f) => [f, f === "_id" ? row.key : encodeCkan(table.column(f) as LogicalColumn, row.values[f], table.timezone)]));
    const known = (f: string): boolean => f === "_id" || table.column(f) !== undefined;
    const kitTypes = Object.fromEntries(table.columns.map((c) => [c.name, kitTypeOf(c)]));
    // V24: `last_modified` is written without a zone, with microseconds.
    const lastModified = `${new Date(versionMs(table)).toISOString().slice(0, 19)}.000000`;

    if (request.kind === "ckan:resource") {
      checkParameters(x, ["id"]);
      if (p.get("id") !== source.resourceId) throw notFound();
      // V24: last_modified, metadata_modified and datastore_active. fake: the other keys and their values.
      return {
        status: 200,
        body: {
          help,
          success: true,
          result: {
            id: source.resourceId,
            name: "Things",
            description: "fake: a resource description",
            datastore_active: true,
            last_modified: options.noLastModified === true ? null : lastModified,
            metadata_modified: lastModified,
            url: `${source.baseUrl}/dataset/things/resource/${source.resourceId}/download/things.csv`,
          },
        },
      };
    }

    if (request.kind === "ckan:fields" || request.kind === "ckan:rows") {
      checkParameters(x, ["resource_id", "limit", "offset", "fields", "filters", "sort", "include_total"], {
        q: "uses q, which searches every field (C19)",
        full_text: "uses full_text, which searches every field (C19)",
      });
      if (p.get("resource_id") !== source.resourceId) throw notFound();
      const fields = p.has("fields") ? list(p.get("fields")) : ["_id", ...table.columns.map((c) => c.name)];
      const unknownFields = fields.filter((f) => !known(f));
      // V31: an unknown field gives `invalid value "x"`.
      if (unknownFields.length > 0) throw invalid("fields", unknownFields.map((f) => `invalid value "${f}"`));
      let filters: Record<string, unknown> = {};
      if (p.has("filters")) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(p.get("filters") as string);
        } catch {
          throw badRequest("filters is not JSON");
        }
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw badRequest("filters is not a JSON object");
        filters = parsed as Record<string, unknown>;
        const unknownFilters = Object.keys(filters).filter((f) => !known(f));
        // fake: an unknown filter field is answered in the form V31 shows for an unknown field.
        if (unknownFilters.length > 0) throw invalid("filters", unknownFilters.map((f) => `invalid value "${f}"`));
        for (const v of Object.values(filters)) if (typeof v !== "string") x.violation("filters values must be text, as the CKAN adapter sends them");
      }
      if (request.kind === "ckan:rows" && p.get("sort") !== "_id") x.violation("pages must be sorted by _id");
      const asked = wholeNumber(p.get("limit"), 100);
      const offset = wholeNumber(p.get("offset"), 0);
      if (asked === undefined || offset === undefined) throw badRequest("limit and offset must be whole numbers");
      // V30: a limit above rows_max is cut, and the response reports the limit applied.
      const limit = Math.min(asked, rowsMax);
      const matching = table.rows().filter((r) =>
        Object.entries(filters).every(([f, value]) => {
          if (f === "_id") return String(r.key) === String(value);
          const c = table.column(f) as LogicalColumn;
          const v = r.values[f];
          if (v === null || v === undefined) return false;
          return c.kind === "number" ? NUMERIC_RE.test(String(value)) && Number(value) === Number(v) : String(v) === String(value);
        }),
      );
      const records = cutPage(matching, offset, limit, x.injection).map((r) => encode(r, fields));
      const result: Record<string, unknown> = {
        include_total: p.get("include_total") !== "false",
        resource_id: source.resourceId,
        // fake: `_full_text` is listed when no fields are named.
        fields: p.has("fields") ? fields.map(fieldDoc) : [...fields.map(fieldDoc), { id: "_full_text", type: "tsvector" }],
        records_format: "objects",
        records,
        limit,
        _links: { start: `/api/3/action/datastore_search?resource_id=${source.resourceId}`, next: `/api/3/action/datastore_search?resource_id=${source.resourceId}&offset=${offset + limit}` },
      };
      if (p.has("offset")) result.offset = offset;
      if (p.has("filters")) result.filters = filters;
      // V30: include_total=false leaves the total out.
      if (p.get("include_total") !== "false") {
        result.total = matching.length;
        result.total_was_estimated = options.totalWasEstimated === true;
      }
      return { status: 200, body: { help, success: true, result } };
    }

    if (request.kind === "ckan:search") {
      checkParameters(x, ["sql"]);
      const sql = p.get("sql") ?? "";
      // V31: a backslash before a quote escapes it, so the statement does not end.
      if (sql.includes("\\'")) {
        x.violation("sql holds a backslash before a quote");
        throw invalid("query", ["Query is not a single statement."]);
      }
      const syntax = parseCkanSql(sql);
      if (!syntax.ok) throw badRequest(`sql does not parse: ${syntax.error}`);
      const statement = syntax.value;
      if (statement.resourceId !== source.resourceId) throw notFound();
      const unknown = [...statement.columns, ...planColumns(statement.plan), ...statement.orderBy].filter((c) => table.column(c) === undefined);
      // fake: the wording for an unknown column in SQL.
      if (unknown.length > 0) throw invalid("query", [...new Set(unknown)].map((c) => `column "${c}" does not exist`));
      if (JSON.stringify(statement.columns) !== JSON.stringify(statement.orderBy)) x.violation("a search must select and order by the same columns");
      const typed = parseCkanSql(sql, kitTypes);
      if (!typed.ok) throw badRequest(`the search plan does not suit the column types: ${typed.error}`);
      const all = table.columns.map((c) => c.name);
      const projected = table
        .rows()
        .map((r) => encode(r, all))
        .filter((row) => evaluatePlan(statement.plan, row, kitTypes))
        .map((row) => Object.fromEntries(statement.columns.map((c) => [c, row[c] ?? null])) as Record<string, Encoded>);
      return { status: 200, body: { help, success: true, result: { records: distinctSorted(projected, statement.columns).slice(0, statement.limit), fields: statement.columns.map(fieldDoc) } } };
    }

    throw notFound();
  });
}

// ---------------------------------------------------------------- ArcGIS

export interface ArcgisFakeOptions extends FakeOptions {
  /** Default 1 000, as on Detroit's layers (V38). */
  maxRecordCount?: number;
  /** Default `OBJECTID`, as on Detroit's blight layer (V38). */
  objectIdField?: string;
  /** Default true (V38). */
  supportsPagination?: boolean;
  /** Default true (V38). */
  supportsDistinct?: boolean;
  /** The layer's `dateFieldsTimeReference`. Default: Detroit's UTC form (V47). `"omit"` leaves the key out. */
  timeReference?: unknown;
  /** Leave out `editingInfo`. */
  noEditingInfo?: boolean;
}

export function fakeArcgis(options: ArcgisFakeOptions): FakePortal {
  const source = FAKE_SOURCES.arcgis;
  const maxRecordCount = options.maxRecordCount ?? 1_000;
  const oid = options.objectIdField ?? "OBJECTID";
  const base = new URL(source.serviceUrl).pathname;
  const kindOf = (url: URL): string => {
    if (url.pathname === `${base}/${source.layerId}`) return "arcgis:layer";
    if (url.pathname === `${base}/${source.layerId}/query`) {
      if (url.searchParams.get("returnCountOnly") === "true") return "arcgis:count";
      return url.searchParams.get("returnDistinctValues") === "true" ? "arcgis:search" : "arcgis:rows";
    }
    return "arcgis:unknown";
  };
  return makePortal("arcgis", source, options, oid, kindOf, (x) => {
    const { table, params: p, request } = x;
    // V40: errors come with HTTP 200 and an error object.
    const queryError = (details: string[]): Reply => new Reply({ status: 200, body: { error: { code: 400, message: "Cannot perform query. Invalid query parameters.", details } } });
    const badRequest = (rule: string): Reply => {
      x.violation(rule);
      return queryError([`fake: ${rule}`]);
    };
    const arcgisType = (c: LogicalColumn): string =>
      c.kind === "text" ? "esriFieldTypeString" : c.kind === "number" ? (c.integer === true ? "esriFieldTypeInteger" : "esriFieldTypeDouble") : (c.arcgisDate ?? "esriFieldTypeDate");
    const fieldDoc = (name: string): Record<string, unknown> => {
      if (name === oid) return { name: oid, type: "esriFieldTypeOID", alias: oid };
      const c = table.column(name) as LogicalColumn;
      return { name: c.name, type: arcgisType(c), alias: c.label ?? c.name };
    };
    const encode = (row: StoredRow, fields: readonly string[]): Record<string, Encoded> =>
      Object.fromEntries(fields.map((f) => [f, f === oid ? row.key : encodeArcgis(table.column(f) as LogicalColumn, row.values[f], table.timezone)]));
    const known = (f: string): boolean => f === oid || table.column(f) !== undefined;
    const kitTypes = Object.fromEntries(table.columns.map((c) => [c.name, kitTypeOf(c)]));

    if (request.kind === "arcgis:unknown") {
      const layer = /\/(\d+)(?:\/query)?$/.exec(request.url.pathname.slice(base.length));
      if (request.url.pathname.startsWith(`${base}/`) && layer !== null) {
        // V40: an unknown layer gives code 400 with this text. fake: the text is in both message and details.
        const text = `The requested layer (layerId: ${layer[1]}) was not found.`;
        return { status: 200, body: { error: { code: 400, message: text, details: [text] } } };
      }
      return { status: 404, text: "fake: not found" };
    }
    if (p.get("f") !== "json") {
      x.violation("does not ask for f=json");
      // V33: the default response format is HTML.
      return { status: 200, text: "<html><body>fake: an HTML page</body></html>" };
    }

    if (request.kind === "arcgis:layer") {
      checkParameters(x, ["f"]);
      // V35, V38: the keys the adapters read. fake: `currentVersion`, `description` and the values.
      const doc: Record<string, unknown> = {
        currentVersion: 11.5,
        id: source.layerId,
        name: "Things",
        type: "Feature Layer",
        description: "fake: a layer description",
        maxRecordCount,
        objectIdField: oid,
        useStandardizedQueries: true,
        advancedQueryCapabilities: {
          supportsPagination: options.supportsPagination ?? true,
          supportsOrderBy: true,
          supportsDistinct: options.supportsDistinct ?? true,
          supportsPaginationOnAggregatedQueries: true,
        },
        fields: [fieldDoc(oid), ...table.columns.map((c) => fieldDoc(c.name))],
      };
      if (options.noEditingInfo !== true) doc.editingInfo = { lastEditDate: versionMs(table) };
      const reference = options.timeReference === undefined ? DETROIT_UTC_TIME_REFERENCE : options.timeReference;
      if (reference !== "omit") doc.dateFieldsTimeReference = reference;
      return { status: 200, body: doc };
    }

    checkParameters(x, ["where", "outFields", "orderByFields", "resultOffset", "resultRecordCount", "returnGeometry", "f", "returnDistinctValues", "returnCountOnly"], {
      fullText: "uses fullText, a full-text search",
    });
    const where = p.get("where");
    if (where === null) throw badRequest("a query must have a where");
    const equalsOf = (): ArcgisEquals[] => {
      const parsed = parseArcgisEquals(where);
      if (!parsed.ok) throw badRequest(`where does not parse as row conditions: ${parsed.error}`);
      // V40: a where the layer cannot read gives "'where' parameter is invalid".
      for (const e of parsed.value) if (!known(e.column)) throw queryError(["'where' parameter is invalid"]);
      for (const e of parsed.value) {
        const c = table.column(e.column);
        if (c === undefined) continue;
        if (c.kind === "date") x.violation(`where compares the date column ${e.column}`);
        else if ((c.kind === "number") === e.quoted) x.violation(`where compares the ${c.kind} column ${e.column} with a ${e.quoted ? "quoted" : "bare"} value`);
      }
      return parsed.value;
    };
    const matches = (row: StoredRow, conditions: readonly ArcgisEquals[]): boolean =>
      conditions.every(({ column, value, quoted }) => {
        if (column === oid) return !quoted && Number(value) === row.key;
        const c = table.column(column) as LogicalColumn;
        const v = row.values[column];
        if (v === null || v === undefined) return false;
        if (c.kind === "number") return !quoted && Number(value) === Number(v);
        return quoted && encodeArcgis(c, v, table.timezone) === value;
      });

    if (request.kind === "arcgis:count") {
      const conditions = equalsOf();
      return { status: 200, body: { count: table.rows().filter((r) => matches(r, conditions)).length } };
    }

    const outFields = list(p.get("outFields"));
    if (outFields.includes("*")) x.violation("asks for all fields with outFields=* (requirement 3.1)");
    const fields = outFields.includes("*") ? [oid, ...table.columns.map((c) => c.name)] : outFields;
    // V40: an unknown field gives "'outFields' parameter is invalid".
    if (fields.length === 0 || fields.some((f) => !known(f))) throw queryError(["'outFields' parameter is invalid"]);
    // V33: geometry is returned unless returnGeometry is false.
    const withGeometry = p.get("returnGeometry") !== "false";
    if (withGeometry) x.violation("asks for geometry: returnGeometry is not false (requirement 3.5)");
    const pagination = options.supportsPagination ?? true;
    const asked = wholeNumber(p.get("resultRecordCount"), maxRecordCount);
    const offset = wholeNumber(p.get("resultOffset"), 0);
    if (asked === undefined || offset === undefined) throw badRequest("resultOffset and resultRecordCount must be whole numbers");
    // V33: paging parameters apply only when the layer supports pagination. V39: the count is cut to maxRecordCount.
    const count = pagination ? Math.min(asked, maxRecordCount) : maxRecordCount;
    const start = pagination ? offset : 0;
    const answer = (rows: ReadonlyArray<Record<string, Encoded>>, more: boolean): Answer => {
      const body: Record<string, unknown> = {
        objectIdFieldName: oid,
        fields: fields.map(fieldDoc),
        features: rows.map((attributes) => (withGeometry ? { attributes, geometry: { x: 0, y: 0 } } : { attributes })),
      };
      // V39: true while more rows exist, absent on the last page.
      if (more) body.exceededTransferLimit = true;
      return { status: 200, body };
    };

    if (request.kind === "arcgis:search") {
      if (options.supportsDistinct === false) throw badRequest("asks for distinct values from a layer that does not support them");
      const syntax = parseArcgisPlan(where);
      if (!syntax.ok) throw badRequest(`where does not parse as a search plan: ${syntax.error}`);
      if (planColumns(syntax.value).some((c) => !known(c))) throw queryError(["'where' parameter is invalid"]);
      const typed = parseArcgisPlan(where, kitTypes);
      if (!typed.ok) throw badRequest(`the search plan does not suit the column types: ${typed.error}`);
      const order = list(p.get("orderByFields")).map((f) => f.replace(/ ASC$/, ""));
      if (JSON.stringify(order) !== JSON.stringify(fields)) x.violation("a search must order by its outFields");
      const all = table.columns.map((c) => c.name);
      const projected = table
        .rows()
        .map((r) => encode(r, all))
        .filter((row) => evaluatePlan(syntax.value, row, kitTypes))
        .map((row) => Object.fromEntries(fields.map((c) => [c, row[c] ?? null])) as Record<string, Encoded>);
      const distinct = distinctSorted(projected, fields);
      return answer(distinct.slice(start, start + count), distinct.length > start + count);
    }

    if (p.has("returnDistinctValues")) x.violation("returnDistinctValues is set on a row read");
    if (p.get("orderByFields") !== `${oid} ASC`) x.violation(`pages must be ordered by ${oid} ASC (V33)`);
    if (!pagination && (p.has("resultOffset") || p.has("resultRecordCount"))) x.violation("pages a layer that does not support pagination");
    const conditions = equalsOf();
    const matching = table.rows().filter((r) => matches(r, conditions));
    const page = cutPage(matching, start, count, x.injection);
    return answer(
      page.map((r) => encode(r, fields)),
      matching.length > start + count,
    );
  });
}

/** A fake for each portal over the same table, with the same options. */
export function fakePortals(options: FakeOptions): Record<PortalType, FakePortal> {
  return { socrata: fakeSocrata(options), ckan: fakeCkan(options), arcgis: fakeArcgis(options) };
}
