/**
 * The live driver (design.md, "Live driver"; build-spec 9.1). It reads a place's records straight from the city's
 * portals through the adapters and core's normaliser, with no back end. When a dataset cannot be read, it serves the
 * dataset's newest snapshot and reports its `takenAt`, so that screens can show "snapshot from {date}". A dataset that
 * cannot be joined to the place, or cannot be read and has no snapshot that includes the place, is reported as not
 * covered, and the report is marked incomplete, so that no screen says that no records were found (C23).
 *
 * Browser-safe. It writes no logs. Every problem message comes from a `PortalError` message or names a file.
 */
import {
  anyStale,
  CitySchema,
  cell,
  fail,
  isStale,
  MappingSchema,
  normaliseBatch,
  ok,
  parseCity,
  parseMapping,
  problemsFromZod,
  questionsFor,
  refColumns,
  summarise,
  type City,
  type CivicRecord,
  type Mapping,
  type Place,
  type Problem,
  type RawRow,
  type Reject,
  type Result,
} from "@civic-data-kit/core";
import { createAdapters } from "./adapters";
import {
  ADDR_SCHEME,
  MAX_MATCH_CONDITIONS,
  parsePlaceId,
  ReadPlaceInputSchema,
  SearchInputSchema,
  type DataDriver,
  type DatasetState,
  type DriverProblem,
  type PlaceHit,
  type PlaceIdParts,
  type PlaceReport,
  type SearchResult,
} from "./driver";
import { PortalError } from "./errors";
import { DEFAULT_METADATA_TTL_MS, MetadataCache, resolveContext } from "./http";
import { rowQueryFor, searchQueryFor } from "./queries";
import { cleanSearchText } from "./search";
import { newestSnapshot, searchSnapshot, snapshotColumns, snapshotCovers, snapshotRows, type Snapshot, type SnapshotStore } from "./snapshot";
import { EqualsSchema, type AdapterContext, type DatasetMeta, type Equals, type Source } from "./types";

/** A city and its mappings, validated. */
export interface LiveCity {
  city: City;
  mappings: Mapping[];
}

/**
 * Validates a city file and its mapping files for the live driver: `parseCity` and `parseMapping`, each mapping's
 * `city` equal to the city key, and each `datasetKey` once. Problems name `city` or `mappings[i]` as their file.
 * Apps that run in the browser import the JSON files at build time and call this.
 */
export function parseLiveCity(cityJson: unknown, mappingJsons: readonly unknown[]): Result<LiveCity> {
  const problems: Problem[] = [];
  const city = parseCity(cityJson, "city");
  if (!city.ok) problems.push(...city.problems);
  const mappings: Mapping[] = [];
  const seen = new Set<string>();
  mappingJsons.forEach((json, i) => {
    const file = `mappings[${i}]`;
    const parsed = parseMapping(json, file);
    if (!parsed.ok) {
      problems.push(...parsed.problems);
      return;
    }
    const m = parsed.value;
    if (city.ok && m.city !== city.value.key) problems.push({ file, path: "city", message: `is "${m.city}" but the city key is "${city.value.key}"` });
    if (seen.has(m.datasetKey)) problems.push({ file, path: "datasetKey", message: `"${m.datasetKey}" is given by more than one mapping` });
    seen.add(m.datasetKey);
    mappings.push(m);
  });
  if (!city.ok || problems.length > 0) return fail(problems);
  return ok({ city: city.value, mappings });
}

export interface LiveDriverOptions {
  cities: readonly LiveCity[];
  /** Where snapshots are read: the memory store in browsers, the file store in Node.js. Neither makes a request. */
  snapshots: SnapshotStore;
  /** The adapters' context. `retry` defaults to `INTERACTIVE_RETRY`; `now` and `metadataTtlMs` to the driver's. */
  adapters?: AdapterContext;
  /** How long column lists and dataset metadata are reused. Default 900 000 (15 minutes). */
  metadataTtlMs?: number;
  now?: () => Date;
}

/** The most `data-changed` reads of one dataset in a row before its snapshot is used (requirement 9.8). */
const DATA_CHANGED_READS = 3;

function problemOf(error: PortalError): DriverProblem {
  const problem: DriverProblem = { code: error.code, message: error.message };
  if (error.columns !== undefined) problem.columns = [...error.columns];
  return problem;
}

/** Runs a portal operation and turns a `PortalError` into a problem. Anything else is a programmer error and is thrown. */
async function attempt<T>(run: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; problem: DriverProblem; error: PortalError }> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof PortalError) return { ok: false, problem: problemOf(error), error };
    throw error;
  }
}

async function collectPages(pages: AsyncIterable<RawRow[]>): Promise<RawRow[]> {
  const rows: RawRow[] = [];
  for await (const page of pages) rows.push(...page);
  return rows;
}

/**
 * Merges the places with one ID from several datasets, in the order given: each field comes from the first place that
 * has it, and `officialIds` are merged by name in the same way.
 */
export function mergePlaces(places: readonly Place[]): Place | undefined {
  if (places.length === 0) return undefined;
  const merged: Record<string, unknown> = {};
  const officialIds: Record<string, string> = {};
  for (const place of places) {
    for (const [key, value] of Object.entries(place)) if (key !== "officialIds" && value !== undefined && !Object.hasOwn(merged, key)) merged[key] = value;
    for (const [name, id] of Object.entries(place.officialIds ?? {})) if (!Object.hasOwn(officialIds, name)) officialIds[name] = id;
  }
  if (Object.keys(officialIds).length > 0) merged.officialIds = officialIds;
  return merged as Place;
}

function earliest(times: readonly string[]): string | undefined {
  let best: string | undefined;
  for (const t of times) if (best === undefined || Date.parse(t) < Date.parse(best)) best = t;
  return best;
}

/** A value of a hit row as condition text: text as published, numbers and true or false written out. */
function conditionText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if ((typeof value === "number" && Number.isFinite(value)) || typeof value === "boolean") return String(value);
  return undefined;
}

/**
 * The `match` conditions of an `addr:` hit for its dataset (design.md, `search` step 4): an `Equals` for each present
 * column of the mapping's address, locality and postcode references, taken from the hit row. Undefined when there is
 * no such column, or the conditions could not be given back to `readPlace`.
 */
function matchOf(mapping: Mapping, hit: RawRow): Equals[] | undefined {
  const columns = [...new Set([mapping.fields.address, mapping.fields.locality, mapping.fields.postcode].flatMap((ref) => (ref === undefined ? [] : refColumns(ref))))];
  const conditions: Equals[] = [];
  for (const column of columns) {
    if (cell(hit, column) === undefined) continue;
    const value = conditionText(hit[column]);
    if (value === undefined) continue;
    const parsed = EqualsSchema.safeParse({ column, value });
    if (!parsed.success) return undefined;
    conditions.push(parsed.data);
  }
  return conditions.length === 0 || conditions.length > MAX_MATCH_CONDITIONS ? undefined : conditions;
}

interface DatasetRead {
  state: DatasetState;
  records: CivicRecord[];
  rejects: Reject[];
  place?: Place;
}

interface DatasetSearch {
  state: DatasetState;
  hits: RawRow[];
  loadedAt: string;
}

/** Creates the live driver (requirement 9). Invalid cities or mappings are programmer errors and throw. */
export function createLiveDriver(options: LiveDriverOptions): DataDriver {
  const now = options.now ?? (() => new Date());
  const ttl = options.metadataTtlMs ?? DEFAULT_METADATA_TTL_MS;
  const cities = new Map<string, LiveCity>();
  for (const live of options.cities) {
    if (!CitySchema.safeParse(live.city).success) throw new Error("createLiveDriver: a city is invalid. Validate it with parseLiveCity first.");
    const key = live.city.key;
    if (cities.has(key)) throw new Error(`createLiveDriver: the city "${key}" is given twice.`);
    const keys = new Set<string>();
    for (const m of live.mappings) {
      if (!MappingSchema.safeParse(m).success) throw new Error(`createLiveDriver: a mapping of "${key}" is invalid. Validate it with parseLiveCity first.`);
      if (m.city !== key) throw new Error(`createLiveDriver: the mapping "${m.datasetKey}" is for "${m.city}", not "${key}".`);
      if (keys.has(m.datasetKey)) throw new Error(`createLiveDriver: the dataset "${m.datasetKey}" of "${key}" is given twice.`);
      keys.add(m.datasetKey);
    }
    cities.set(key, { city: live.city, mappings: [...live.mappings].sort((a, b) => (a.datasetKey < b.datasetKey ? -1 : a.datasetKey > b.datasetKey ? 1 : 0)) });
  }

  const context: AdapterContext = { ...(options.adapters ?? {}) };
  if (context.now === undefined) context.now = now;
  if (context.metadataTtlMs === undefined) context.metadataTtlMs = ttl;
  const adapters = createAdapters(context);
  // The driver keeps each dataset's metadata for the time to live; the adapters keep the column lists (requirement 9.9).
  const metadata = new MetadataCache<DatasetMeta>(resolveContext({ now, metadataTtlMs: ttl }));

  /** The city and the app's datasets for an input, or why the input is refused. */
  const scope = (cityKey: string, app: string): { ok: true; live: LiveCity; datasets: Mapping[] } | { ok: false; problems: Problem[] } => {
    const live = cities.get(cityKey);
    if (live === undefined) return { ok: false, problems: [{ path: "city", message: "is not a city of this driver" }] };
    if (!live.city.apps.some((a) => a === app)) return { ok: false, problems: [{ path: "app", message: `is not an app of the city "${cityKey}"` }] };
    return { ok: true, live, datasets: live.mappings.filter((m) => m.app === app) };
  };

  /** Steps 2 and the search's column check: the live column list must hold every requested column. */
  const checkColumns = async (mapping: Mapping): Promise<DriverProblem | undefined> => {
    const listed = await attempt(() => adapters.for(mapping.source).listColumns(mapping.source));
    if (!listed.ok) return listed.problem;
    const known = new Set(listed.value.map((c) => c.fieldName));
    const missing = snapshotColumns(mapping).filter((c) => !known.has(c));
    if (missing.length === 0) return undefined;
    return {
      code: "schema-drift",
      message: `${mapping.datasetKey}: the dataset's live column list lacks ${missing.length === 1 ? "the requested column" : "the requested columns"} ${missing.map((c) => JSON.stringify(c)).join(", ")}`,
      columns: missing,
    };
  };

  const snapshotState = (mapping: Mapping, snapshot: Snapshot, covered: boolean, problems: DriverProblem[]): DatasetState => {
    const state: DatasetState = {
      datasetKey: mapping.datasetKey,
      read: "snapshot",
      covered,
      loadedAt: snapshot.takenAt,
      stale: isStale({ sourceUpdatedAt: snapshot.sourceUpdatedAt, loadedAt: snapshot.takenAt, now: now(), staleAfterDays: mapping.freshness.staleAfterDays }),
      snapshotTakenAt: snapshot.takenAt,
      problems,
    };
    if (snapshot.sourceUpdatedAt !== undefined) state.sourceUpdatedAt = snapshot.sourceUpdatedAt;
    return state;
  };

  const noneState = (mapping: Mapping, problems: DriverProblem[]): DatasetState => ({ datasetKey: mapping.datasetKey, read: "none", covered: false, stale: false, problems });

  const noSnapshot = (mapping: Mapping): DriverProblem => ({ code: "no-snapshot", message: `${mapping.datasetKey}: no usable snapshot, so the dataset was not read` });

  /** `readPlace` steps 2 to 6 for one dataset that can be joined to the place. */
  const readDataset = async (live: LiveCity, mapping: Mapping, placeId: string, conditions: Equals[]): Promise<DatasetRead> => {
    const { city } = live;
    const source: Source = mapping.source;
    const adapter = adapters.for(source);
    const problems: DriverProblem[] = [];
    const normalise = (rows: RawRow[], loadedAt: string) => {
      const result = normaliseBatch({ mapping, timezone: city.timezone, rows, loadedAt, now: now() });
      const read: Omit<DatasetRead, "state"> = { records: result.records.filter((r) => r.placeId === placeId), rejects: result.rejects };
      const place = result.places.find((p) => p.placeId === placeId);
      if (place !== undefined) read.place = place;
      return read;
    };

    const liveRead = async (): Promise<{ ok: true; rows: RawRow[]; loadedAt: string; meta?: DatasetMeta } | { ok: false; problem: DriverProblem }> => {
      const drift = await checkColumns(mapping);
      if (drift !== undefined) return { ok: false, problem: drift };
      // Only the update time: the driver never uses the row count, whose full-table request can take minutes (C48).
      const meta = await attempt(() => metadata.get(`${city.key}:${mapping.datasetKey}`, () => adapter.getDatasetMeta(source, { rowCount: false })));
      if (!meta.ok) problems.push(meta.problem);
      for (let read = 1; ; read += 1) {
        const loadedAt = now().toISOString();
        const rows = await attempt(() => collectPages(adapter.fetchRows(source, rowQueryFor(mapping, conditions))));
        if (rows.ok) return meta.ok ? { ok: true, rows: rows.value, loadedAt, meta: meta.value } : { ok: true, rows: rows.value, loadedAt };
        if (rows.error.code === "data-changed" && read < DATA_CHANGED_READS) continue;
        return { ok: false, problem: rows.problem };
      }
    };

    const result = await liveRead();
    if (result.ok) {
      const updatedAt = result.meta?.updatedAt;
      const state: DatasetState = {
        datasetKey: mapping.datasetKey,
        read: "live",
        covered: true,
        loadedAt: result.loadedAt,
        stale: isStale({ sourceUpdatedAt: updatedAt, loadedAt: result.loadedAt, now: now(), staleAfterDays: mapping.freshness.staleAfterDays }),
        problems,
      };
      if (updatedAt !== undefined) state.sourceUpdatedAt = updatedAt;
      return { state, ...normalise(result.rows, result.loadedAt) };
    }

    // Step 6: the newest snapshot.
    problems.push(result.problem);
    const newest = await newestSnapshot(options.snapshots, city, mapping);
    if (newest.snapshot === undefined) return { state: noneState(mapping, [...problems, noSnapshot(mapping), ...newest.problems]), records: [], rejects: [] };
    const snapshot = newest.snapshot;
    if (!snapshotCovers(snapshot, placeId)) {
      const missing: DriverProblem = { code: "not-in-snapshot", message: `${mapping.datasetKey}: snapshot ${newest.name ?? ""} does not include this place, so the dataset does not cover it` };
      return { state: snapshotState(mapping, snapshot, false, [...problems, ...newest.problems, missing]), records: [], rejects: [] };
    }
    return { state: snapshotState(mapping, snapshot, true, [...problems, ...newest.problems]), ...normalise(snapshotRows(snapshot, mapping, conditions), snapshot.takenAt) };
  };

  /** `readPlace` step 1: the conditions that select the place's rows in a dataset, or why the dataset cannot be joined. */
  const joinOf = (mapping: Mapping, parts: PlaceIdParts, match: Record<string, Equals[]> | undefined): { conditions: Equals[] } | { why: string } => {
    if (parts.scheme === mapping.place.idScheme) return { conditions: [{ column: mapping.place.idField, value: parts.value }] };
    if (parts.scheme === ADDR_SCHEME) {
      if (match !== undefined && Object.hasOwn(match, mapping.datasetKey)) return { conditions: (match[mapping.datasetKey] as Equals[]).map((e) => ({ ...e })) };
      return { why: `${mapping.datasetKey}: the place ID uses the ${ADDR_SCHEME}: form and no match values were given for this dataset` };
    }
    return { why: `${mapping.datasetKey}: its places use the scheme "${mapping.place.idScheme}", not "${parts.scheme}", and datasets are never joined through officialIds` };
  };

  /** The search for one dataset (design.md, `search` step 2). */
  const searchDataset = async (live: LiveCity, mapping: Mapping, text: string, limit: number): Promise<DatasetSearch> => {
    const query = searchQueryFor(mapping, text, limit);
    const loadedAt = now().toISOString();
    const drift = await checkColumns(mapping);
    const found = drift === undefined ? await attempt(() => adapters.for(mapping.source).searchAddresses(mapping.source, query)) : { ok: false as const, problem: drift };
    if (found.ok) {
      const stale = isStale({ loadedAt, now: now(), staleAfterDays: mapping.freshness.staleAfterDays });
      return { state: { datasetKey: mapping.datasetKey, read: "live", covered: true, loadedAt, stale, problems: [] }, hits: found.value, loadedAt };
    }
    const newest = await newestSnapshot(options.snapshots, live.city, mapping);
    if (newest.snapshot === undefined) return { state: noneState(mapping, [found.problem, noSnapshot(mapping), ...newest.problems]), hits: [], loadedAt };
    const snapshot = newest.snapshot;
    // A snapshot of listed places holds only part of the dataset, so the search did not cover it.
    const state = snapshotState(mapping, snapshot, snapshot.scope.kind === "all", [found.problem, ...newest.problems]);
    return { state, hits: searchSnapshot(snapshot, query), loadedAt: snapshot.takenAt };
  };

  return {
    async readPlace(raw) {
      const parsed = ReadPlaceInputSchema.safeParse(raw);
      if (!parsed.success) return fail(problemsFromZod(parsed.error));
      const input = parsed.data;
      const found = scope(input.city, input.app);
      if (!found.ok) return fail(found.problems);
      const { live, datasets } = found;
      const parts = parsePlaceId(input.placeId) as PlaceIdParts;
      const problems: Problem[] = [];
      for (const [datasetKey, conditions] of Object.entries(input.match ?? {})) {
        const mapping = datasets.find((m) => m.datasetKey === datasetKey);
        if (mapping === undefined) {
          problems.push({ path: `match.${datasetKey}`, message: `is not a dataset of the app "${input.app}" in "${input.city}"` });
          continue;
        }
        const requested = new Set(snapshotColumns(mapping));
        conditions.forEach((c, i) => {
          if (!requested.has(c.column)) problems.push({ path: `match.${datasetKey}[${i}].column`, message: `"${c.column}" is not one of the dataset's requested columns` });
        });
      }
      if (problems.length > 0) return fail(problems);

      const reads = await Promise.all(
        datasets.map((mapping) => {
          const join = joinOf(mapping, parts, input.match);
          if ("why" in join) return Promise.resolve<DatasetRead>({ state: noneState(mapping, [{ code: "not-joined", message: join.why }]), records: [], rejects: [] });
          const read = readDataset(live, mapping, input.placeId, join.conditions);
          if (parts.scheme !== ADDR_SCHEME) return read;
          // An addr: place is read by the spelling of one search hit. Rows that spell the address differently are not read (decision 22).
          return read.then((r) =>
            r.state.covered
              ? { ...r, state: { ...r.state, problems: [...r.state.problems, { code: "address-spelling" as const, message: `${mapping.datasetKey}: read by the address spelling of the search hit, so rows that spell the address differently are not included` }] } }
              : r,
          );
        }),
      );

      const covered = reads.filter((r) => r.state.covered);
      const place = mergePlaces(covered.flatMap((r) => (r.place === undefined ? [] : [r.place])));
      const records = covered.flatMap((r) => r.records);
      const stale = anyStale(covered.map((r) => r.state.stale));
      const report: PlaceReport = { records, rejects: reads.flatMap((r) => r.rejects.map((j) => ({ ...j, datasetKey: r.state.datasetKey }))), questions: [], datasets: reads.map((r) => r.state), stale, complete: reads.length > 0 && reads.every((r) => r.state.covered && !r.state.problems.some((p) => p.code === "address-spelling")) };
      const loaded = earliest(covered.flatMap((r) => (r.state.loadedAt === undefined ? [] : [r.state.loadedAt])));
      if (covered.length > 0 && loaded !== undefined) report.summary = summarise(input.placeId, records, { dataLoadedAt: loaded, stale });
      if (place !== undefined) {
        report.place = place;
        report.questions = questionsFor(place, records, { timezone: live.city.timezone, now: now() });
      }
      return ok(report);
    },

    async search(raw) {
      const parsed = SearchInputSchema.safeParse(raw);
      if (!parsed.success) return fail(problemsFromZod(parsed.error));
      const input = parsed.data;
      const found = scope(input.city, input.app);
      if (!found.ok) return fail(found.problems);
      const { live, datasets } = found;
      if (cleanSearchText(input.text) === "") return ok<SearchResult>({ hits: [], datasets: [] });

      const searched = await Promise.all(datasets.map((mapping) => searchDataset(live, mapping, input.text, input.limit)));
      const merged = new Map<string, { places: Place[]; match: Record<string, Equals[]> }>();
      searched.forEach((result, i) => {
        const mapping = datasets[i] as Mapping;
        for (const hit of result.hits) {
          // Core builds a place from a row it rejects (C11), so a hit row of place columns gives its place. Its reject is discarded.
          const place = normaliseBatch({ mapping, timezone: live.city.timezone, rows: [hit], loadedAt: result.loadedAt, now: now() }).places[0];
          if (place === undefined) continue;
          const entry = merged.get(place.placeId) ?? { places: [], match: {} };
          entry.places.push(place);
          if (parsePlaceId(place.placeId)?.scheme === ADDR_SCHEME && !Object.hasOwn(entry.match, mapping.datasetKey)) {
            const conditions = matchOf(mapping, hit);
            if (conditions !== undefined) entry.match[mapping.datasetKey] = conditions;
          }
          merged.set(place.placeId, entry);
        }
      });
      const hits: PlaceHit[] = [...merged.values()].slice(0, input.limit).map((entry) => {
        const hit: PlaceHit = { place: mergePlaces(entry.places) as Place };
        if (Object.keys(entry.match).length > 0) hit.match = entry.match;
        return hit;
      });
      return ok({ hits, datasets: searched.map((s) => s.state) });
    },
  };
}
