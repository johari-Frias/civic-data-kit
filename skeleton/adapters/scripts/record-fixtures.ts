/**
 * The command behind `pnpm fixtures:record` (design.md, "Recorded fixtures").
 *
 *   pnpm fixtures:record                      records every entry of test/fixtures/plan.json
 *   pnpm fixtures:record --entry <name> ...   records only the named entries
 *
 * Each plan entry names a mapping, an operation and its arguments. A column-list entry (decision 18) names no
 * mapping: it gives a source block and the columns to treat as blocked, so that a dataset's column list can be
 * recorded before its test mapping is written. The recorder runs the operation through `createAdapters` with
 * `BATCH_RETRY` and a recording `fetch`, reduces each response, and writes `test/fixtures/<portal>/<name>.<n>.json`,
 * where `n` counts the requests of the entry from 1. Each recording names the entry's mapping, or for a column-list
 * entry carries its `blockedFields` instead. Before writing an entry it removes that entry's earlier files, so the
 * files on disk are exactly the requests just made.
 *
 * Reductions: only the `content-type`, `last-modified` and `retry-after` headers are kept; metadata bodies keep
 * only the keys the adapters read; row bodies and error bodies are kept as received.
 *
 * Refusals, for each of which the entry writes nothing: the mapping cannot be read or fails the schema; a request
 * got no response; a body is not JSON or does not have the shape its reduction expects; a request goes to an
 * endpoint the recorder cannot reduce; a URL carries a token parameter; a row key is outside the requested
 * columns and the row identifier; a body holds a blocked key (compared without case) or an email address.
 *
 * It prints only file names, statuses, row counts and problems. Problems name requests by number and paths by
 * their keys, never a value, a URL query or a token.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMapping, SourceSchema, type Mapping } from "@civic-data-kit/core";
import { findRepoRoot, readJson } from "@civic-data-kit/core/cities";
import { z } from "zod";
import { findEmails, findKeys } from "../../../scripts/privacy";
import { createAdapters, type Adapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import { BATCH_RETRY, type RetryPolicy } from "../src/http";
import { rowQueryFor, searchQueryFor } from "../src/queries";
import { ColumnNameSchema, EqualsSchema, MAX_PAGE_SIZE, MAX_SEARCH_LIMIT, type AdapterContext, type PortalType, type Source } from "../src/types";

/** The folder of the fixtures, from the repository root. */
export const FIXTURES_DIR = ["skeleton", "adapters", "test", "fixtures"] as const;

/** The headers a recording keeps. */
export const KEPT_HEADERS = ["content-type", "last-modified", "retry-after"] as const;

const MappingPathSchema = z
  .string()
  .regex(/^[A-Za-z0-9_.\-/]+\.mapping\.json$/, { message: "must be a path to a .mapping.json file, from the repository root, with forward slashes" })
  .refine((p) => !p.split("/").includes("..") && !p.startsWith("/"), { message: "must not leave the repository" });

/** The columns a column-list entry and its recordings treat as blocked (decision 18). */
const BlockedFieldsSchema = z.array(z.string().min(1, { message: "column names must not be empty" }));

const RecordedAtSchema = z.iso.datetime({ offset: true });
const RequestSchema = z.strictObject({ method: z.literal("GET"), url: z.url({ protocol: /^https$/ }) });
const ResponseSchema = z.strictObject({
  status: z.int().min(200).max(599),
  headers: z.partialRecord(z.enum(KEPT_HEADERS), z.string()),
  body: z.unknown(),
});

/** One recorded request and response. */
export const FixtureSchema = z.union([
  z.strictObject({
    recordedAt: RecordedAtSchema,
    /** Path, from the repository root, of the mapping whose blocked fields apply. */
    mapping: MappingPathSchema,
    request: RequestSchema,
    response: ResponseSchema,
  }),
  z.strictObject({
    recordedAt: RecordedAtSchema,
    /** The blocked fields of the column-list entry that made the recording, in place of a mapping (decision 18). */
    blockedFields: BlockedFieldsSchema,
    request: RequestSchema,
    response: ResponseSchema,
  }),
]);

export type Fixture = z.infer<typeof FixtureSchema>;

/** True for a query parameter whose name says it carries a token, such as `$$app_token` or `token`. */
export function isTokenParameter(name: string): boolean {
  return /token/i.test(name);
}

/** Part of the file names: lower-case letters and digits joined by single hyphens. */
const EntryNameSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: "must be lower-case letters and digits joined by single hyphens" });

const EntryBase = {
  name: EntryNameSchema,
  mapping: MappingPathSchema,
  /** Replaces the mapping's source block, for reads of a dataset or layer that does not exist. */
  source: SourceSchema.optional(),
};

/**
 * A column list recorded before the dataset's mapping exists (decision 18). It names no mapping. `source` is checked
 * with core's `SourceSchema`, and `blockedFields` holds the columns that the recorder and the privacy check treat
 * as blocked for the entry.
 */
export const ColumnListEntrySchema = z.strictObject({
  name: EntryNameSchema,
  operation: z.literal("listColumns"),
  source: SourceSchema,
  blockedFields: BlockedFieldsSchema,
});

export type ColumnListEntry = z.infer<typeof ColumnListEntrySchema>;

/** An entry that names the mapping whose requested columns and blocked fields apply. */
export const MappingEntrySchema = z.discriminatedUnion("operation", [
  z.strictObject({ ...EntryBase, operation: z.literal("listColumns") }),
  z.strictObject({ ...EntryBase, operation: z.literal("getDatasetMeta") }),
  z.strictObject({
    ...EntryBase,
    operation: z.literal("fetchRows"),
    where: z.array(EqualsSchema).optional(),
    pageSize: z.int().min(1).max(MAX_PAGE_SIZE).optional(),
    /** Replaces the mapping's requested columns, for a read that names a column the dataset lacks. */
    columns: z.array(ColumnNameSchema).min(1).optional(),
  }),
  z.strictObject({ ...EntryBase, operation: z.literal("searchAddresses"), text: z.string().max(1_000), limit: z.int().min(1).max(MAX_SEARCH_LIMIT) }),
]);

export type MappingEntry = z.infer<typeof MappingEntrySchema>;

export const PlanEntrySchema = z.union([ColumnListEntrySchema, MappingEntrySchema]);

export type PlanEntry = z.infer<typeof PlanEntrySchema>;

/** True for a column-list entry, which names no mapping (decision 18). */
export function isColumnListEntry(entry: PlanEntry): entry is ColumnListEntry {
  return !("mapping" in entry);
}

export const PlanSchema = z.strictObject({
  entries: z.array(PlanEntrySchema).refine((entries) => new Set(entries.map((e) => e.name)).size === entries.length, { message: "entry names must be unique" }),
});

export type Plan = z.infer<typeof PlanSchema>;

// ---------------------------------------------------------------- reductions

type Json = unknown;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (Object.hasOwn(source, k)) out[k] = source[k];
  return out;
}

/** What a request asked for, read from its URL. */
export type RequestKind = "socrata-columns" | "socrata-view" | "socrata-count" | "socrata-rows" | "ckan-resource" | "ckan-records" | "arcgis-layer" | "arcgis-query";

export function requestKind(url: URL): RequestKind | undefined {
  const path = url.pathname;
  if (/\/api\/views\/[a-z0-9]{4}-[a-z0-9]{4}\/columns\.json$/.test(path)) return "socrata-columns";
  if (/\/api\/views\/[a-z0-9]{4}-[a-z0-9]{4}\.json$/.test(path)) return "socrata-view";
  if (/\/resource\/[a-z0-9]{4}-[a-z0-9]{4}\.json$/.test(path)) return url.searchParams.get("$select") === "count(*) AS n" ? "socrata-count" : "socrata-rows";
  if (/\/api\/3\/action\/resource_show$/.test(path)) return "ckan-resource";
  if (/\/api\/3\/action\/datastore_search(_sql)?$/.test(path)) return "ckan-records";
  if (/\/FeatureServer\/\d+$/.test(path)) return "arcgis-layer";
  if (/\/FeatureServer\/\d+\/query$/.test(path)) return "arcgis-query";
  return undefined;
}

export interface Reduced {
  body: Json;
  /** The rows the body holds, as received, for the row-key check and the row count. */
  rows: Array<Record<string, unknown>>;
  /** True for a body that answers a row read or a search, so the recorder prints its row count. */
  rowBody: boolean;
  /** The object ID field a layer document names. */
  objectIdField?: string;
}

/** Thrown when a body does not have the shape its reduction expects. */
class ShapeError extends Error {}

const shape = (ok: boolean, what: string): void => {
  if (!ok) throw new ShapeError(what);
};

function rowsOf(list: unknown, what: string): Array<Record<string, unknown>> {
  shape(Array.isArray(list) && (list as unknown[]).every(isObject), what);
  return list as Array<Record<string, unknown>>;
}

/**
 * Reduces one response body (design.md, "Recorded fixtures"). An error response (HTTP 400 and up, or a body
 * whose top level holds an `error` object) is kept as received. Throws `ShapeError` for a body its reduction cannot read.
 */
export function reduceBody(kind: RequestKind, status: number, body: Json): Reduced {
  if (status >= 400 || (isObject(body) && isObject(body.error))) return { body, rows: [], rowBody: false };
  switch (kind) {
    case "socrata-columns": {
      const columns = rowsOf(body, "a list of columns");
      return { body: columns.map((c) => pick(c, ["fieldName", "name", "dataTypeName"])), rows: [], rowBody: false };
    }
    case "socrata-view":
      shape(isObject(body), "a view document");
      return { body: pick(body as Record<string, unknown>, ["rowsUpdatedAt"]), rows: [], rowBody: false };
    case "socrata-count":
      return { body: rowsOf(body, "a count").map((r) => pick(r, ["n"])), rows: [], rowBody: false };
    case "socrata-rows":
      return { body, rows: rowsOf(body, "a list of rows"), rowBody: true };
    case "ckan-resource": {
      shape(isObject(body) && isObject(body.result), "a resource_show response");
      const b = body as { success?: unknown; result: Record<string, unknown> };
      return { body: { ...pick(b, ["success"]), result: pick(b.result, ["last_modified"]) }, rows: [], rowBody: false };
    }
    case "ckan-records": {
      shape(isObject(body) && isObject(body.result), "a DataStore response");
      const b = body as { success?: unknown; result: Record<string, unknown> };
      const result: Record<string, unknown> = pick(b.result, ["total", "limit", "total_was_estimated"]);
      let rows: Array<Record<string, unknown>> = [];
      let rowBody = false;
      if (Object.hasOwn(b.result, "fields")) {
        result.fields = rowsOf(b.result.fields, "a list of fields").map((f) => {
          const out = pick(f, ["id", "type"]);
          if (isObject(f.info) && typeof f.info.label === "string") out.info = { label: f.info.label };
          return out;
        });
      }
      if (Object.hasOwn(b.result, "records")) {
        rows = rowsOf(b.result.records, "a list of records");
        result.records = b.result.records;
        // A request with limit 0 reads only the fields and the total, not rows.
        rowBody = b.result.limit !== 0;
      }
      return { body: { ...pick(b, ["success"]), result }, rows, rowBody };
    }
    case "arcgis-layer": {
      shape(isObject(body), "a layer document");
      const b = body as Record<string, unknown>;
      const out = pick(b, ["name", "type", "maxRecordCount", "objectIdField", "dateFieldsTimeReference"]);
      if (isObject(b.advancedQueryCapabilities)) out.advancedQueryCapabilities = pick(b.advancedQueryCapabilities, ["supportsPagination", "supportsDistinct"]);
      if (isObject(b.editingInfo)) out.editingInfo = pick(b.editingInfo, ["lastEditDate"]);
      if (Object.hasOwn(b, "fields")) out.fields = rowsOf(b.fields, "a list of fields").map((f) => pick(f, ["name", "type", "alias"]));
      const reduced: Reduced = { body: out, rows: [], rowBody: false };
      if (typeof b.objectIdField === "string") reduced.objectIdField = b.objectIdField;
      return reduced;
    }
    case "arcgis-query": {
      shape(isObject(body), "a query response");
      const b = body as Record<string, unknown>;
      if (!Object.hasOwn(b, "features")) return { body, rows: [], rowBody: false };
      const features = rowsOf(b.features, "a list of features");
      return { body, rows: features.map((f) => (isObject(f.attributes) ? f.attributes : {})), rowBody: true };
    }
  }
}

// ---------------------------------------------------------------- recording

interface Exchange {
  url: string;
  response?: { status: number; headers: Fixture["response"]["headers"]; text: string };
}

function recordingFetch(inner: typeof fetch, exchanges: Exchange[]): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const exchange: Exchange = { url };
    exchanges.push(exchange);
    const response = await inner(input, init);
    const text = await response.text();
    const headers: Fixture["response"]["headers"] = {};
    for (const name of KEPT_HEADERS) {
      const value = response.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    exchange.response = { status: response.status, headers, text };
    const noBody = response.status === 204 || response.status === 205 || response.status === 304;
    return new Response(noBody ? null : text, { status: response.status, statusText: response.statusText, headers: response.headers });
  }) as typeof fetch;
}

export interface RecorderOptions {
  /** The repository root: mappings are read from here and fixtures written under it. */
  root: string;
  /** Default: `globalThis.fetch`. */
  fetch?: typeof fetch;
  /** Default: `createAdapters` from `src/adapters.ts`. */
  createAdapters?: (context: AdapterContext) => Adapters;
  /** Default: `BATCH_RETRY`. */
  retry?: RetryPolicy;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  /** Default: `console.log`. */
  print?: (line: string) => void;
}

export interface EntryOutcome {
  name: string;
  written: boolean;
  /** Paths of the files written, relative to the fixtures folder, with forward slashes. */
  files: string[];
  problems: string[];
}

async function runOperation(entry: MappingEntry, mapping: Mapping, source: Source, adapters: Adapters): Promise<void> {
  const adapter = adapters.for(source);
  switch (entry.operation) {
    case "listColumns":
      await adapter.listColumns(source);
      return;
    case "getDatasetMeta":
      await adapter.getDatasetMeta(source);
      return;
    case "fetchRows": {
      const query = rowQueryFor(mapping, entry.where ?? [], entry.pageSize);
      if (entry.columns !== undefined) query.columns = [...entry.columns];
      for await (const page of adapter.fetchRows(source, query)) void page;
      return;
    }
    case "searchAddresses":
      await adapter.searchAddresses(source, searchQueryFor(mapping, entry.text, entry.limit));
      return;
  }
}

function queryColumns(entry: MappingEntry, mapping: Mapping): string[] {
  if (entry.operation === "fetchRows") return entry.columns ?? rowQueryFor(mapping, []).columns;
  if (entry.operation === "searchAddresses") return searchQueryFor(mapping, entry.text, entry.limit).columns;
  return [];
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** Records one plan entry. Writes its files only when nothing refuses it. */
export async function recordEntry(entry: PlanEntry, options: RecorderOptions): Promise<EntryOutcome> {
  const print = options.print ?? ((line: string) => console.log(line));
  const outcome: EntryOutcome = { name: entry.name, written: false, files: [], problems: [] };
  const refuse = (problem: string): EntryOutcome => {
    outcome.problems.push(problem);
    return outcome;
  };

  // What applies to the entry: its mapping, or for a column-list entry its own source and blocked fields (decision 18).
  let source: Source;
  let blockedFields: string[];
  let columns: string[];
  let run: (adapters: Adapters) => Promise<void>;
  /** What each recording names in place of its blocked fields: the mapping, or the column-list entry's blocked fields. */
  let names: { mapping: string } | { blockedFields: string[] };
  if (isColumnListEntry(entry)) {
    const listed = entry.source;
    source = listed;
    blockedFields = [...entry.blockedFields];
    columns = [];
    run = async (adapters) => {
      await adapters.for(listed).listColumns(listed);
    };
    names = { blockedFields: [...entry.blockedFields] };
  } else {
    const mappingJson = readJson(options.root, join(options.root, ...entry.mapping.split("/")));
    if (!mappingJson.ok) return refuse(`mapping ${entry.mapping} cannot be read: ${mappingJson.problem.message}`);
    const parsed = parseMapping(mappingJson.value, entry.mapping);
    if (!parsed.ok) return refuse(`mapping ${entry.mapping} does not pass the schema: ${parsed.problems.map((p) => `${p.path} ${p.message}`).join("; ")}`);
    const mapping = parsed.value;
    const read = entry.source ?? mapping.source;
    source = read;
    blockedFields = [...mapping.blockedFields];
    columns = queryColumns(entry, mapping);
    run = (adapters) => runOperation(entry, mapping, read, adapters);
    names = { mapping: entry.mapping };
  }
  const portal: PortalType = source.portal;

  const exchanges: Exchange[] = [];
  const context: AdapterContext = {
    fetch: recordingFetch(options.fetch ?? ((input, init) => globalThis.fetch(input, init)), exchanges),
    retry: options.retry ?? BATCH_RETRY,
  };
  if (options.now !== undefined) context.now = options.now;
  if (options.sleep !== undefined) context.sleep = options.sleep;
  const adapters = (options.createAdapters ?? createAdapters)(context);

  let ended = "ok";
  try {
    await run(adapters);
  } catch (error) {
    if (!(error instanceof PortalError)) return refuse(`the operation failed with ${errorName(error)}, which is not a PortalError`);
    ended = error.status === undefined ? error.code : `${error.code} (HTTP ${error.status})`;
    if (exchanges.length === 0) return refuse(`made no request: ${error.message}`);
  }

  const blocked = new Set(blockedFields);
  const allowed = new Set([...columns, ":id", "_id"]);
  const reduced: Array<{ n: number; exchange: Exchange; reduced: Reduced }> = [];
  exchanges.forEach((exchange, i) => {
    const n = i + 1;
    const url = new URL(exchange.url);
    if ([...url.searchParams.keys()].some(isTokenParameter)) outcome.problems.push(`request ${n} carries a token parameter in its URL`);
    if (exchange.response === undefined) {
      outcome.problems.push(`request ${n} got no response (a network error or a timeout)`);
      return;
    }
    let body: unknown;
    try {
      body = JSON.parse(exchange.response.text) as unknown;
    } catch {
      outcome.problems.push(`the body of request ${n} (HTTP ${exchange.response.status}) is not JSON`);
      return;
    }
    const kind = requestKind(url);
    if (kind === undefined) {
      outcome.problems.push(`request ${n} goes to ${url.origin}${url.pathname}, which the recorder cannot reduce`);
      return;
    }
    try {
      const r = reduceBody(kind, exchange.response.status, body);
      if (r.objectIdField !== undefined) allowed.add(r.objectIdField);
      reduced.push({ n, exchange, reduced: r });
    } catch (error) {
      if (!(error instanceof ShapeError)) throw error;
      outcome.problems.push(`the body of request ${n} is not ${error.message}`);
    }
  });

  for (const { n, reduced: r } of reduced) {
    const outside = [...new Set(r.rows.flatMap((row) => Object.keys(row)).filter((k) => !allowed.has(k)))];
    for (const key of outside) outcome.problems.push(`request ${n} returned the row key ${JSON.stringify(key)}, which is outside the requested columns and the row identifier`);
    for (const at of findKeys(r.body, blocked)) outcome.problems.push(`request ${n} holds the blocked field at ${at}`);
    for (const at of findEmails(r.body)) outcome.problems.push(`request ${n} holds an email address at ${at}`);
  }

  if (outcome.problems.length > 0) return outcome;

  const dir = join(options.root, ...FIXTURES_DIR, portal);
  mkdirSync(dir, { recursive: true });
  const own = new RegExp(`^${entry.name}\\.\\d+\\.json$`);
  for (const old of readdirSync(dir).filter((f) => own.test(f))) rmSync(join(dir, old));
  const recordedAt = (options.now ?? (() => new Date()))().toISOString();
  for (const { n, exchange, reduced: r } of reduced) {
    const response = exchange.response as NonNullable<Exchange["response"]>;
    const fixture: Fixture = { recordedAt, ...names, request: { method: "GET", url: exchange.url }, response: { status: response.status, headers: response.headers, body: r.body } };
    const file = `${portal}/${entry.name}.${n}.json`;
    writeFileSync(join(dir, `${entry.name}.${n}.json`), `${JSON.stringify(FixtureSchema.parse(fixture), null, 2)}\n`, "utf8");
    outcome.files.push(file);
    print(`${file} HTTP ${response.status}${r.rowBody ? `, ${r.rows.length} ${r.rows.length === 1 ? "row" : "rows"}` : ""}`);
  }
  outcome.written = true;
  print(`${entry.name}: ${reduced.length} ${reduced.length === 1 ? "request" : "requests"} recorded, the operation ended ${ended === "ok" ? "without error" : `with ${ended}`}`);
  return outcome;
}

/** Records the entries of a plan, or only those named in `only`. */
export async function recordPlan(plan: Plan, options: RecorderOptions, only?: readonly string[]): Promise<EntryOutcome[]> {
  const print = options.print ?? ((line: string) => console.log(line));
  const entries = only === undefined || only.length === 0 ? plan.entries : plan.entries.filter((e) => only.includes(e.name));
  const outcomes: EntryOutcome[] = [];
  for (const entry of entries) {
    const outcome = await recordEntry(entry, options);
    for (const problem of outcome.problems) print(`${entry.name}: not recorded: ${problem}`);
    outcomes.push(outcome);
  }
  return outcomes;
}

/** Parses the command's arguments: `--entry <name>`, repeated. */
export function parseArguments(args: readonly string[]): { ok: true; only: string[] } | { ok: false; problem: string } {
  const only: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--entry" && args[i + 1] !== undefined && !(args[i + 1] as string).startsWith("--")) {
      only.push(args[i + 1] as string);
      i += 1;
    } else return { ok: false, problem: `unknown argument ${JSON.stringify(arg)}. Use --entry <name>, repeated, or no arguments.` };
  }
  return { ok: true, only };
}

/** Runs the command. Returns the exit code. */
export async function main(args: readonly string[], options: Omit<RecorderOptions, "root"> & { root?: string } = {}): Promise<number> {
  const print = options.print ?? ((line: string) => console.log(line));
  const parsedArgs = parseArguments(args);
  if (!parsedArgs.ok) {
    print(parsedArgs.problem);
    return 1;
  }
  const root = options.root ?? findRepoRoot(process.cwd());
  const planFile = join(root, ...FIXTURES_DIR, "plan.json");
  const json = readJson(root, planFile);
  if (!json.ok) {
    print(`plan.json: ${json.problem.message}`);
    return 1;
  }
  const plan = PlanSchema.safeParse(json.value);
  if (!plan.success) {
    for (const issue of plan.error.issues) print(`plan.json: ${issue.path.join(".")} ${issue.message}`);
    return 1;
  }
  const unknown = parsedArgs.only.filter((name) => !plan.data.entries.some((e) => e.name === name));
  if (unknown.length > 0) {
    print(`plan.json has no entry named ${unknown.map((n) => JSON.stringify(n)).join(", ")}.`);
    return 1;
  }
  if (plan.data.entries.length === 0) {
    print("plan.json has no entries, so there is nothing to record.");
    return 0;
  }
  const outcomes = await recordPlan(plan.data, { ...options, root, print }, parsedArgs.only);
  const failed = outcomes.filter((o) => !o.written).length;
  print(failed === 0 ? `Recorded ${outcomes.length} ${outcomes.length === 1 ? "entry" : "entries"}.` : `${failed} of ${outcomes.length} entries were not recorded.`);
  return failed === 0 ? 0 : 1;
}

const invoked = process.argv[1];
const self = fileURLToPath(import.meta.url);
const same = (a: string, b: string): boolean => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (invoked !== undefined && existsSync(invoked) && same(resolve(invoked), self)) {
  process.exitCode = await main(process.argv.slice(2));
}
