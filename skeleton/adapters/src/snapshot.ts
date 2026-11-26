/**
 * Snapshots (design.md, "Snapshots"): saved copies of a dataset's rows that the live driver serves when a portal fails.
 *
 * A snapshot file is `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`, where the date is the UTC date of
 * `takenAt` (C22). It holds every row of the dataset (scope `all`) or the rows of listed places (scope `places`),
 * and only the mapping's requested columns. A file committed to Git is at most `SNAPSHOT_MAX_BYTES` (decision 1).
 *
 * Browser-safe: snapshots are read through a `SnapshotStore`, which makes no request. The memory store here serves
 * the files bundled with an app build (decision 2). The file store and the file writer are in `node.ts`.
 */
import { z } from "zod";
import {
  cell,
  formatPath,
  IsoDateTimeSchema,
  KEY_RE,
  parseNumber,
  problemsFromZod,
  requestedColumns,
  SourceSchema,
  fail,
  ok,
  type City,
  type Column,
  type Mapping,
  type RawRow,
  type Result,
} from "@civic-data-kit/core";
import type { DriverProblem } from "./driver";
import { allowedColumns, toRawRow, validateSearchQuery } from "./rows";
import { buildSearchPlan, evaluatePlan, missingSearchColumns } from "./search";
import { ColumnNameSchema, type AddressHit, type Equals, type SearchQuery } from "./types";

/** The snapshot format version. */
export const SNAPSHOT_VERSION = 1;

/** The largest snapshot committed to Git: 10 000 000 bytes of the UTF-8 text `serialiseSnapshot` writes (decision 1). */
export const SNAPSHOT_MAX_BYTES = 10_000_000;

const KeySchema = z.string().regex(KEY_RE, { message: "must be lower-case letters and digits, separated by single hyphens" });

/** A row value: text, a finite number, or true or false. */
const RowValueSchema = z.union([z.string(), z.number(), z.boolean()], { message: "must be text, a finite number, or true or false" });

/** Which rows a snapshot holds: every row of the dataset, or the rows of the listed places. */
export const SnapshotScopeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("all") }),
  z.strictObject({
    kind: z.literal("places"),
    placeIds: z.array(z.string().min(1, { message: "must not be empty" })).min(1, { message: "must list at least one place" }),
  }),
]);
export type SnapshotScope = z.infer<typeof SnapshotScopeSchema>;

/** True when each item is greater than the one before it: sorted, without repeats. */
const strictlySorted = (items: readonly string[]): boolean => items.every((item, i) => i === 0 || (items[i - 1] as string) < item);

/**
 * The snapshot file format (design.md, "Format"). Strict. `sourceUpdatedAt` is left out when the portal publishes
 * no update time (requirement 7.3); freshness is then measured from `takenAt`.
 */
export const SnapshotSchema = z
  .strictObject({
    snapshotVersion: z.literal(SNAPSHOT_VERSION),
    city: KeySchema,
    datasetKey: KeySchema,
    takenAt: IsoDateTimeSchema,
    sourceUpdatedAt: IsoDateTimeSchema.optional(),
    source: SourceSchema,
    /** `requestedColumns(mapping)` without blocked fields: sorted, without repeats, plain identifiers. */
    columns: z.array(ColumnNameSchema).min(1, { message: "must name at least one column" }),
    /** The kit type of each column, from the dataset's column list. */
    types: z.record(z.string(), z.string().min(1, { message: "must not be empty" })),
    scope: SnapshotScopeSchema,
    rows: z.array(z.record(z.string(), RowValueSchema)),
  })
  .superRefine((s, ctx) => {
    if (!strictlySorted(s.columns)) ctx.addIssue({ code: "custom", path: ["columns"], message: "must be sorted, without repeats" });
    const columns = new Set(s.columns);
    for (const column of s.columns) if (!Object.hasOwn(s.types, column)) ctx.addIssue({ code: "custom", path: ["types"], message: `has no entry for the column "${column}"` });
    if (Object.keys(s.types).some((key) => !columns.has(key))) ctx.addIssue({ code: "custom", path: ["types"], message: "has an entry for a column that is not in columns" });
    if (s.scope.kind === "places") {
      const { placeIds } = s.scope;
      if (!strictlySorted(placeIds)) ctx.addIssue({ code: "custom", path: ["scope", "placeIds"], message: "must be sorted, without repeats" });
      placeIds.forEach((id, i) => {
        if (!id.startsWith(`${s.city}:`)) ctx.addIssue({ code: "custom", path: ["scope", "placeIds", i], message: `must start with "${s.city}:"` });
      });
    }
    s.rows.forEach((row, i) => {
      if (Object.keys(row).some((key) => !columns.has(key))) ctx.addIssue({ code: "custom", path: ["rows", i], message: "has a key that is not one of the columns" });
    });
  });
export type Snapshot = z.infer<typeof SnapshotSchema>;

/** The UTC date of an ISO date-time, as `YYYY-MM-DD`. */
export function snapshotDate(takenAt: string): string {
  const ms = Date.parse(takenAt);
  if (Number.isNaN(ms)) throw new Error(`snapshotDate: "${takenAt}" is not a date-time.`);
  return new Date(ms).toISOString().slice(0, 10);
}

/** The file name of a snapshot: `<datasetKey>.<YYYY-MM-DD>.json`, with the UTC date of `takenAt` (requirement 11.1). */
export function snapshotFileName(datasetKey: string, takenAt: string): string {
  return `${datasetKey}.${snapshotDate(takenAt)}.json`;
}

/** True for a file name that a store lists for a dataset: it starts with `<datasetKey>.` and ends in `.json`. */
export function isSnapshotFileOf(name: string, datasetKey: string): boolean {
  return name.startsWith(`${datasetKey}.`) && name.endsWith(".json");
}

/** The columns a snapshot of a mapping holds: its requested columns, without any blocked field. */
export function snapshotColumns(mapping: Mapping): string[] {
  return allowedColumns(requestedColumns(mapping), mapping.blockedFields);
}

export interface BuildSnapshotInput {
  mapping: Mapping;
  /** The dataset's live column list. The kit type of each requested column comes from it. */
  columns: readonly Column[];
  /** ISO date-time with an offset: when the rows were read. */
  takenAt: string;
  /** The portal's last update of the dataset, when it publishes one. */
  sourceUpdatedAt?: string | undefined;
  /** Place IDs are sorted and repeats removed. */
  scope: SnapshotScope;
  /** Rows as read. Only the mapping's requested columns are kept, never a blocked field (requirement 11.3). */
  rows: ReadonlyArray<Record<string, unknown>>;
}

/**
 * Builds a snapshot of a mapping's rows and validates it against `SnapshotSchema`. Every row passes through the
 * column filter with the mapping's requested columns and blocked fields, so a blocked field or another column that
 * arrives in a row is left out. Fails when the column list lacks a requested column, or the result fails the schema.
 */
export function buildSnapshot(input: BuildSnapshotInput): Result<Snapshot> {
  const { mapping } = input;
  const columns = snapshotColumns(mapping);
  const listed = new Map(input.columns.map((c) => [c.fieldName, c.dataTypeName]));
  const missing = columns.filter((c) => !listed.has(c));
  if (missing.length > 0) {
    return fail(missing.map((c) => ({ path: "columns", message: `the dataset's column list lacks the requested column "${c}"` })));
  }
  const scope: SnapshotScope = input.scope.kind === "all" ? { kind: "all" } : { kind: "places", placeIds: [...new Set(input.scope.placeIds)].sort() };
  const snapshot: Record<string, unknown> = {
    snapshotVersion: SNAPSHOT_VERSION,
    city: mapping.city,
    datasetKey: mapping.datasetKey,
    takenAt: input.takenAt,
  };
  if (input.sourceUpdatedAt !== undefined) snapshot.sourceUpdatedAt = input.sourceUpdatedAt;
  Object.assign(snapshot, {
    source: { ...mapping.source },
    columns,
    types: Object.fromEntries(columns.map((c) => [c, listed.get(c) as string])),
    scope,
    rows: input.rows.map((row) => toRawRow(row, columns)),
  });
  const parsed = SnapshotSchema.safeParse(snapshot);
  return parsed.success ? ok(parsed.data) : fail(problemsFromZod(parsed.error));
}

/** A row on one line, as `serialiseSnapshot` writes it: compact JSON with its keys in `columns` order. */
function rowJson(row: RawRow, columns: readonly string[]): string {
  return JSON.stringify(Object.fromEntries(columns.filter((c) => Object.hasOwn(row, c)).map((c) => [c, row[c]])));
}

const ROW_INDENT = "    ";

/** The number of bytes `text` takes in UTF-8. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * The bytes one row adds to the text `serialiseSnapshot` writes: its indented line and the comma and line feed after
 * it. The sum over the rows is never more than the size of the file, so `snapshot:save` can stop a read as soon as the
 * rows alone pass `SNAPSHOT_MAX_BYTES` (design.md, "Making and refreshing a snapshot", step 6).
 */
export function serialisedRowBytes(row: RawRow, columns: readonly string[]): number {
  return utf8Length(`${ROW_INDENT}${rowJson(row, columns)}`) + 2;
}

function schemaPaths(error: z.ZodError, limit = 5): string {
  const paths = [...new Set(error.issues.map((i) => formatPath(i.path) || "(the whole file)"))];
  return paths.length <= limit ? paths.join(", ") : `${paths.slice(0, limit).join(", ")} and ${paths.length - limit} more`;
}

/**
 * The text of a snapshot file (design.md, "Format"): the keys in the order of the format, with two-space indentation,
 * except that each row is on one line with its keys in `columns` order. The text ends with a line feed, uses LF line
 * endings and holds no byte order mark. The same snapshot content always gives the same text. Throws for a snapshot
 * that fails `SnapshotSchema`, which is a programmer error.
 */
export function serialiseSnapshot(snapshot: Snapshot): string {
  const parsed = SnapshotSchema.safeParse(snapshot);
  if (!parsed.success) throw new Error(`serialiseSnapshot: the snapshot does not pass the snapshot schema at ${schemaPaths(parsed.error)}.`);
  const s = parsed.data;
  const entries: Array<[string, unknown]> = [
    ["snapshotVersion", s.snapshotVersion],
    ["city", s.city],
    ["datasetKey", s.datasetKey],
    ["takenAt", s.takenAt],
  ];
  if (s.sourceUpdatedAt !== undefined) entries.push(["sourceUpdatedAt", s.sourceUpdatedAt]);
  entries.push(
    ["source", s.source],
    ["columns", s.columns],
    ["types", Object.fromEntries(s.columns.map((c) => [c, s.types[c]]))],
    ["scope", s.scope.kind === "all" ? { kind: "all" } : { kind: "places", placeIds: s.scope.placeIds }],
  );
  const lines = entries.map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value, null, 2).replaceAll("\n", "\n  ")}`);
  const rows = s.rows.length === 0 ? `  "rows": []` : `  "rows": [\n${s.rows.map((row) => `${ROW_INDENT}${rowJson(row, s.columns)}`).join(",\n")}\n  ]`;
  return `{\n${[...lines, rows].join(",\n")}\n}\n`;
}

// ---------------------------------------------------------------- reading

/** One snapshot file as a store lists it. `json` is undefined when the file is not valid JSON. */
export interface SnapshotFile {
  name: string;
  json: unknown;
}

/** Lists a dataset's snapshot files. A store makes no request (requirement 10.8). */
export interface SnapshotStore {
  list(city: string, datasetKey: string): Promise<SnapshotFile[]>;
}

/**
 * A store over snapshot files held in memory, such as the JSON files bundled with an app build (decision 2).
 * Browser-safe. It lists a city's files whose name starts with `<datasetKey>.` and ends in `.json`.
 */
export function memorySnapshotStore(files: ReadonlyArray<SnapshotFile & { city: string }>): SnapshotStore {
  const kept = files.map((f) => ({ city: f.city, name: f.name, json: f.json }));
  return {
    list: async (city, datasetKey) => kept.filter((f) => f.city === city && isSnapshotFileOf(f.name, datasetKey)).map((f) => ({ name: f.name, json: f.json })),
  };
}

/** What a snapshot file is worth for a mapping. */
export type SnapshotCheck =
  | { kind: "usable"; name: string; snapshot: Snapshot }
  /** It fails the schema, is badly named, or is for another city or dataset. */
  | { kind: "invalid"; name: string; problem: DriverProblem }
  /** It is valid, but its source differs from the mapping's or it lacks a requested column. */
  | { kind: "incompatible"; name: string; snapshot: Snapshot; problem: DriverProblem };

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * Checks one snapshot file against a city and a mapping (design.md, "Reading"). Problems name the file and never
 * hold a row value.
 */
export function classifySnapshotFile(file: SnapshotFile, city: Pick<City, "key">, mapping: Mapping): SnapshotCheck {
  const { name } = file;
  const invalid = (why: string): SnapshotCheck => ({ kind: "invalid", name, problem: { code: "snapshot-invalid", message: `snapshot ${name} ${why}` } });
  if (file.json === undefined) return invalid("is not valid JSON");
  const parsed = SnapshotSchema.safeParse(file.json);
  if (!parsed.success) return invalid(`does not pass the snapshot schema at ${schemaPaths(parsed.error)}`);
  const snapshot = parsed.data;
  if (snapshot.city !== city.key) return invalid(`is for the city "${snapshot.city}", not "${city.key}"`);
  if (snapshot.datasetKey !== mapping.datasetKey) return invalid(`is for the dataset "${snapshot.datasetKey}", not "${mapping.datasetKey}"`);
  const expected = snapshotFileName(mapping.datasetKey, snapshot.takenAt);
  if (name !== expected) return invalid(`is not named ${expected}, as the dataset key and the UTC date of its takenAt require`);
  if (!sameJson(snapshot.source, mapping.source)) {
    return { kind: "incompatible", name, snapshot, problem: { code: "snapshot-incompatible", message: `snapshot ${name} was taken from another source than the mapping's` } };
  }
  const held = new Set(snapshot.columns);
  const missing = snapshotColumns(mapping).filter((c) => !held.has(c));
  if (missing.length > 0) {
    return {
      kind: "incompatible",
      name,
      snapshot,
      problem: { code: "snapshot-incompatible", message: `snapshot ${name} lacks ${missing.length === 1 ? "a requested column" : "requested columns"}: ${missing.map((c) => JSON.stringify(c)).join(", ")}`, columns: missing },
    };
  }
  return { kind: "usable", name, snapshot };
}

export interface NewestSnapshot {
  /** The usable snapshot with the latest `takenAt`; on a tie, the one with the greater file name. */
  snapshot?: Snapshot;
  /** The file name of `snapshot`. */
  name?: string;
  /** One problem for every file that was refused. */
  problems: DriverProblem[];
}

/**
 * The newest usable snapshot of a mapping's dataset (requirements 10.2 and 10.5): of the files that are valid and
 * compatible, the one with the latest `takenAt`, and on a tie the greater file name, and then the one listed first.
 * Every refused file is reported.
 */
export async function newestSnapshot(store: SnapshotStore, city: Pick<City, "key">, mapping: Mapping): Promise<NewestSnapshot> {
  const files = await store.list(city.key, mapping.datasetKey);
  const problems: DriverProblem[] = [];
  let best: { name: string; snapshot: Snapshot; at: number } | undefined;
  for (const file of files) {
    const check = classifySnapshotFile(file, city, mapping);
    if (check.kind !== "usable") {
      problems.push(check.problem);
      continue;
    }
    const at = Date.parse(check.snapshot.takenAt);
    if (best === undefined || at > best.at || (at === best.at && check.name > best.name)) best = { name: check.name, snapshot: check.snapshot, at };
  }
  return best === undefined ? { problems } : { snapshot: best.snapshot, name: best.name, problems };
}

/** True when a snapshot holds the rows of a place: scope `all`, or scope `places` listing it. */
export function snapshotCovers(snapshot: Snapshot, placeId: string): boolean {
  return snapshot.scope.kind === "all" || snapshot.scope.placeIds.includes(placeId);
}

/** A number literal, as the adapters write a condition on a number column (design.md, "ArcGIS adapter"). */
const NUMBER_LITERAL_RE = /^-?\d+(\.\d+)?$/;

/**
 * True when a condition holds for a snapshot row as a portal evaluates it in a row read: on a `number` column the
 * values compare as numbers, and only when the condition's value is a number literal; on any other column the row's
 * text, exactly as stored, equals the value. The text is not trimmed, because a portal compares the stored text:
 * a value stored as `"P4 "` does not match `P4` (found by property PA6).
 */
export function conditionHolds(row: RawRow, condition: Equals, types: Readonly<Record<string, string>>): boolean {
  if (!Object.hasOwn(row, condition.column)) return false;
  const value = row[condition.column];
  if (types[condition.column] === "number") {
    if (!NUMBER_LITERAL_RE.test(condition.value)) return false;
    const stored = cell(row, condition.column);
    const n = stored === undefined ? undefined : parseNumber(stored);
    return n !== undefined && n.ok && n.value === Number(condition.value);
  }
  const text = typeof value === "string" ? value : (typeof value === "number" && Number.isFinite(value)) || typeof value === "boolean" ? String(value) : undefined;
  return text === condition.value;
}

/**
 * The snapshot rows where every condition holds, as `conditionHolds` compares them, passed through the column filter
 * with the mapping's current requested columns and blocked fields (requirement 10.3). So a snapshot gives the rows a
 * live read of the same conditions gives (property PA6).
 */
export function snapshotRows(snapshot: Snapshot, mapping: Mapping, where: readonly Equals[]): RawRow[] {
  const allowed = snapshotColumns(mapping);
  return snapshot.rows.filter((row) => where.every((e) => conditionHolds(row, e, snapshot.types))).map((row) => toRawRow(row, allowed));
}

function rank(value: unknown): number {
  return value === undefined ? 0 : typeof value === "number" ? 1 : typeof value === "boolean" ? 2 : 3;
}

function compareValues(a: unknown, b: unknown): number {
  const d = rank(a) - rank(b);
  if (d !== 0) return d;
  if (typeof a === "number" && typeof b === "number") return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Searches a snapshot with the same search plan as the portal query (requirement 10.7): the plan is built with the
 * snapshot's `types`, the matching rows are reduced to distinct combinations of the query's columns, sorted by those
 * columns, and the first `limit` are returned. Throws for an invalid query (`PortalError` `invalid-query`, as the
 * adapters refuse it) or a reference column the snapshot has no type for, which are programmer errors: the live driver
 * searches only compatible snapshots with queries built from their mapping.
 */
export function searchSnapshot(snapshot: Snapshot, query: SearchQuery): AddressHit[] {
  // The same refusals as the adapters: a blocked field, or a reference column outside the query's columns.
  const q = validateSearchQuery(query, { portal: snapshot.source.portal, endpoint: snapshot.source.landingUrl });
  const missing = missingSearchColumns(q, snapshot.types);
  if (missing.length > 0) throw new Error(`searchSnapshot: the snapshot has no type for ${missing.map((c) => JSON.stringify(c)).join(", ")}.`);
  const plan = buildSearchPlan(q, snapshot.types);
  if (plan === undefined) return [];
  const columns = allowedColumns(q.columns, q.blockedFields);
  const distinct = new Map<string, AddressHit>();
  for (const row of snapshot.rows) {
    if (!evaluatePlan(plan, row, snapshot.types)) continue;
    const hit = toRawRow(row, columns);
    const key = JSON.stringify(columns.map((c) => (Object.hasOwn(hit, c) ? hit[c] : null)));
    if (!distinct.has(key)) distinct.set(key, hit);
  }
  return [...distinct.values()]
    .sort((a, b) => {
      for (const c of columns) {
        const d = compareValues(Object.hasOwn(a, c) ? a[c] : undefined, Object.hasOwn(b, c) ? b[c] : undefined);
        if (d !== 0) return d;
      }
      return 0;
    })
    .slice(0, q.limit);
}
