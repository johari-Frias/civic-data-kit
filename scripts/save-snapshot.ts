/**
 * The command behind `pnpm snapshot:save` (portal-adapters design, "Making and refreshing a snapshot").
 *
 *   pnpm snapshot:save --city <key> --dataset <datasetKey> --all
 *   pnpm snapshot:save --city <key> --dataset <datasetKey> --place <placeId> [--place <placeId> ...]
 *
 * It reads a dataset through its adapter with the batch retry policy, for every row (scope `all`) or for the listed
 * places (scope `places`), and writes `cities/<city>/snapshots/<datasetKey>.<YYYY-MM-DD>.json`. It writes nothing when
 * the live column list lacks a requested column, a read fails, the snapshot holds a blocked field or an email address,
 * or the file would be larger than 10 MB. After writing, it removes the dataset's previous snapshot of the same scope
 * (decision 3); Git history keeps the old files. A Socrata app token is read from the environment variable
 * `SOCRATA_APP_TOKEN` and is never printed.
 *
 * It prints the path, the row count, the size and the files removed or left in place, and never a row value.
 * It exits with code 1 on any problem.
 */
import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { KEY_RE, type Mapping, type RawRow } from "@civic-data-kit/core";
import { findRepoRoot, repoPath } from "@civic-data-kit/core/cities";
import {
  BATCH_RETRY,
  buildSnapshot,
  classifySnapshotFile,
  createAdapters,
  EqualsSchema,
  parsePlaceId,
  PortalError,
  rowQueryFor,
  serialisedRowBytes,
  serialiseSnapshot,
  SNAPSHOT_MAX_BYTES,
  snapshotColumns,
  utf8Length,
  type AdapterContext,
  type Equals,
  type PortalAdapter,
  type RetryPolicy,
  type Snapshot,
  type SnapshotScope,
} from "@civic-data-kit/adapters";
import { fileSnapshotStore, loadLiveCity, writeSnapshotFile } from "@civic-data-kit/adapters/node";
import { findEmails, findKeys } from "./privacy";

/** Rows per request: the largest page an adapter may be asked for, which each adapter caps at its portal's maximum. */
export const SNAPSHOT_PAGE_SIZE = 50_000;

/** How many times one read is made when it stops with `data-changed`: once, and up to two more times. */
const DATA_CHANGED_READS = 3;

const USAGE = [
  "Usage:",
  "  pnpm snapshot:save --city <key> --dataset <datasetKey> --all",
  "  pnpm snapshot:save --city <key> --dataset <datasetKey> --place <placeId> [--place <placeId> ...]",
].join("\n");

const KeySchema = z.string().regex(KEY_RE, { message: "must be lower-case letters and digits joined by single hyphens" });

export const SaveArgumentsSchema = z
  .strictObject({
    city: KeySchema,
    dataset: KeySchema,
    all: z.boolean(),
    places: z.array(z.string().min(1, { message: "must not be empty" })),
  })
  .refine((a) => a.all !== a.places.length > 0, { message: "give exactly one of --all or at least one --place", path: ["scope"] });

export type SaveArguments = z.infer<typeof SaveArgumentsSchema>;

/** Parses the command's arguments with zod (step 1). Place IDs are sorted and repeats removed. */
export function parseArguments(args: readonly string[]): { ok: true; value: SaveArguments } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const given: { city?: string; dataset?: string; all: boolean; places: string[] } = { all: false, places: [] };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] as string;
    const value = args[i + 1];
    const takesValue = arg === "--city" || arg === "--dataset" || arg === "--place";
    if (takesValue && (value === undefined || value.startsWith("--"))) {
      problems.push(`${arg} needs a value`);
      continue;
    }
    if (arg === "--all") {
      if (given.all) problems.push("--all is given twice");
      given.all = true;
    } else if (arg === "--city" || arg === "--dataset") {
      const key = arg === "--city" ? "city" : "dataset";
      if (given[key] !== undefined) problems.push(`${arg} is given twice`);
      given[key] = value as string;
      i += 1;
    } else if (arg === "--place") {
      given.places.push(value as string);
      i += 1;
    } else problems.push(`unknown argument ${JSON.stringify(arg)}`);
  }
  if (problems.length > 0) return { ok: false, problems };
  const parsed = SaveArgumentsSchema.safeParse({ ...given, places: [...new Set(given.places)].sort() });
  if (!parsed.success) {
    const name: Record<string, string> = { city: "--city", dataset: "--dataset", places: "--place", scope: "--all or --place" };
    return { ok: false, problems: parsed.error.issues.map((issue) => `${name[String(issue.path[0])] ?? "the arguments"} ${issue.message}`) };
  }
  return { ok: true, value: parsed.data };
}

export interface SaveOptions {
  /** The repository root. Default: the folder holding pnpm-workspace.yaml at or above the working directory. */
  root?: string;
  /** Default: `globalThis.fetch`. */
  fetch?: typeof fetch;
  /** Default: `BATCH_RETRY`. */
  retry?: RetryPolicy;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  /** Where `SOCRATA_APP_TOKEN` is read. Default: `process.env`. */
  env?: Readonly<Record<string, string | undefined>>;
  /** Default: `console.log`. */
  print?: (line: string) => void;
}

type RowsRead = { kind: "rows"; rows: RawRow[]; bytes: number } | { kind: "too-large"; bytes: number };

/**
 * Step 6 for one set of conditions: collects every page, adding up the size of each row as `serialiseSnapshot` writes it,
 * and stops the read as soon as the rows alone pass `SNAPSHOT_MAX_BYTES`. A `data-changed` read is repeated up to two
 * more times. Any other failure throws.
 */
async function readRows(adapter: PortalAdapter, mapping: Mapping, where: Equals[], before: number): Promise<RowsRead> {
  const columns = snapshotColumns(mapping);
  for (let read = 1; ; read += 1) {
    const rows: RawRow[] = [];
    let bytes = before;
    try {
      for await (const page of adapter.fetchRows(mapping.source, rowQueryFor(mapping, where, SNAPSHOT_PAGE_SIZE))) {
        for (const row of page) {
          rows.push(row);
          bytes += serialisedRowBytes(row, columns);
          // Leaving the loop ends the read: no further page is requested.
          if (bytes > SNAPSHOT_MAX_BYTES) return { kind: "too-large", bytes };
        }
      }
      return { kind: "rows", rows, bytes };
    } catch (error) {
      if (error instanceof PortalError && error.code === "data-changed" && read < DATA_CHANGED_READS) continue;
      throw error;
    }
  }
}

function tooLarge(dataset: string, bytes: number, all: boolean, during: boolean): string {
  const size = during ? `the rows read reached ${bytes} bytes when the read was stopped` : `it is ${bytes} bytes`;
  const hint = all ? " A dataset whose full snapshot is this large needs scope places: list its places with --place." : "";
  return `${dataset}: the snapshot exceeds the 10 MB limit for snapshots committed to Git: ${size}, and the limit is ${SNAPSHOT_MAX_BYTES} bytes.${hint} Nothing was written.`;
}

/** Runs the command. Returns the exit code. */
export async function main(args: readonly string[], options: SaveOptions = {}): Promise<number> {
  const print = options.print ?? ((line: string) => console.log(line));
  const parsedArgs = parseArguments(args);
  if (!parsedArgs.ok) {
    for (const problem of parsedArgs.problems) print(problem);
    print(USAGE);
    return 1;
  }
  const { city, dataset, all, places } = parsedArgs.value;
  const root = options.root ?? findRepoRoot(process.cwd());

  // Step 2: the city, the mapping and the places.
  const live = loadLiveCity(root, city);
  if (!live.ok) {
    for (const p of live.problems) print(`${p.file ?? `cities/${city}`}${p.path === "" ? "" : ` ${p.path}`}: ${p.message}`);
    return 1;
  }
  const mapping = live.value.mappings.find((m) => m.datasetKey === dataset);
  if (mapping === undefined) {
    print(`cities/${city} has no mapping for the dataset "${dataset}".`);
    return 1;
  }
  const reads: Equals[][] = [];
  if (all) reads.push([]);
  const placeProblems: string[] = [];
  for (const placeId of places) {
    const parts = parsePlaceId(placeId);
    if (parts === undefined || parts.city !== city || parts.scheme !== mapping.place.idScheme) {
      placeProblems.push(`--place ${JSON.stringify(placeId)} must be ${city}:${mapping.place.idScheme}:<value>, the form of this dataset's place IDs.`);
      continue;
    }
    const condition = EqualsSchema.safeParse({ column: mapping.place.idField, value: parts.value });
    if (!condition.success) {
      placeProblems.push(`--place ${JSON.stringify(placeId)} has a value that cannot be read: ${condition.error.issues.map((i) => i.message).join("; ")}.`);
      continue;
    }
    reads.push([condition.data]);
  }
  if (placeProblems.length > 0) {
    for (const p of placeProblems) print(p);
    return 1;
  }

  // Step 3: the adapters, with the batch retry policy and the deployment's token, if any.
  const context: AdapterContext = { retry: options.retry ?? BATCH_RETRY };
  if (options.fetch !== undefined) context.fetch = options.fetch;
  if (options.now !== undefined) context.now = options.now;
  if (options.sleep !== undefined) context.sleep = options.sleep;
  if (options.random !== undefined) context.random = options.random;
  const token = (options.env ?? process.env).SOCRATA_APP_TOKEN;
  if (token !== undefined && token !== "") context.socrataAppToken = token;
  const adapter = createAdapters(context).for(mapping.source);
  const now = options.now ?? (() => new Date());

  const scope: SnapshotScope = all ? { kind: "all" } : { kind: "places", placeIds: places };

  /** Steps 4 to 7. Each problem is printed here; undefined means the command stops. */
  const take = async (): Promise<{ snapshot: Snapshot; rowCount: number } | undefined> => {
    // Step 4: the live column list must hold every requested column.
    const columns = await adapter.listColumns(mapping.source);
    const known = new Set(columns.map((c) => c.fieldName));
    const missing = snapshotColumns(mapping).filter((c) => !known.has(c));
    if (missing.length > 0) {
      print(`${dataset}: the dataset's live column list lacks the requested ${missing.length === 1 ? "column" : "columns"} ${missing.map((c) => JSON.stringify(c)).join(", ")}. Nothing was written.`);
      return undefined;
    }

    // Step 5: the source's update time, and the time the snapshot is taken.
    const meta = await adapter.getDatasetMeta(mapping.source);
    const takenAt = now().toISOString();

    // Step 6: the rows, stopping as soon as they alone pass the size limit.
    const rows: RawRow[] = [];
    let bytes = 0;
    for (const where of reads) {
      const read = await readRows(adapter, mapping, where, bytes);
      if (read.kind === "too-large") {
        print(tooLarge(dataset, read.bytes, all, true));
        return undefined;
      }
      rows.push(...read.rows);
      bytes = read.bytes;
    }

    // Step 7: build and validate.
    const built = buildSnapshot({ mapping, columns, takenAt, sourceUpdatedAt: meta.updatedAt, scope, rows });
    if (!built.ok) {
      for (const p of built.problems) print(`${dataset}: the snapshot is not valid${p.path === "" ? "" : ` at ${p.path}`}: ${p.message}. Nothing was written.`);
      return undefined;
    }
    return { snapshot: built.value, rowCount: rows.length };
  };

  let taken: { snapshot: Snapshot; rowCount: number } | undefined;
  try {
    taken = await take();
  } catch (error) {
    if (!(error instanceof PortalError)) throw error;
    print(`${dataset}: the read failed: ${error.message}. Nothing was written, and existing snapshots are unchanged.`);
    return 1;
  }
  if (taken === undefined) return 1;
  const { snapshot, rowCount } = taken;

  // Step 8: no blocked field and no email address.
  const blockedAt = findKeys(snapshot, new Set(mapping.blockedFields));
  const emailsAt = findEmails(snapshot);
  if (blockedAt.length > 0 || emailsAt.length > 0) {
    for (const at of blockedAt) print(`${dataset}: the snapshot holds a blocked field at ${at}.`);
    for (const at of emailsAt) print(`${dataset}: the snapshot holds an email address at ${at}.`);
    print(`${dataset}: nothing was written.`);
    return 1;
  }

  // Step 9: the size of the text as written.
  const size = utf8Length(serialiseSnapshot(snapshot));
  if (size > SNAPSHOT_MAX_BYTES) {
    print(tooLarge(dataset, size, all, false));
    return 1;
  }

  // Step 10: write to <name>.tmp, then rename to <name>, replacing a file of that name whatever its scope.
  const written = writeSnapshotFile(root, snapshot);
  const scopeText = scope.kind === "all" ? "scope all" : `scope places, ${scope.placeIds.length} ${scope.placeIds.length === 1 ? "place" : "places"}`;
  print(`Wrote ${repoPath(root, written.path)}: ${rowCount} ${rowCount === 1 ? "row" : "rows"}, ${written.bytes} bytes, ${scopeText}.`);

  // Steps 11 and 12: remove the previous snapshot of the same scope; list the files left in place.
  const dir = join(root, "cities", city, "snapshots");
  const others = (await fileSnapshotStore(root).list(city, dataset)).filter((f) => f.name !== written.name);
  let failed = false;
  for (const file of others) {
    const check = classifySnapshotFile(file, live.value.city, mapping);
    const path = join(dir, file.name);
    if (check.kind !== "invalid" && check.snapshot.scope.kind === snapshot.scope.kind) {
      try {
        rmSync(path);
        print(`Removed ${repoPath(root, path)}, the previous snapshot of the same scope.`);
      } catch (error) {
        failed = true;
        print(`Could not remove ${repoPath(root, path)}: ${error instanceof Error ? error.message : String(error)}. Reading still picks the newest valid snapshot.`);
      }
    } else {
      const why = check.kind === "invalid" ? `it fails validation: ${check.problem.message}` : `it has scope ${check.snapshot.scope.kind}`;
      print(`Left in place ${repoPath(root, path)}: ${why}.`);
    }
  }
  return failed ? 1 : 0;
}

const invoked = process.argv[1];
const self = fileURLToPath(import.meta.url);
const same = (a: string, b: string): boolean => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (invoked !== undefined && existsSync(invoked) && same(resolve(invoked), self)) {
  process.exitCode = await main(process.argv.slice(2));
}
