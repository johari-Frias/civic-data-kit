/**
 * Recorded portal responses for the end-to-end journeys (kit-ui design.md "End-to-end tests": Portal replay and
 * Recording). This file holds no Playwright code, so its rules are unit-tested in Vitest.
 *
 * A journey's recordings are `skeleton/ui/e2e/recordings/<app>/<journey>/NNN.json`, one per request in the order the
 * journey made them, each a fixture of the adapters' `FixtureSchema` that names its mapping, and `meta.json`:
 * `{ recordedAt, recordings: [{ file, mapping }] }`. A request is answered when its method, origin, path and the
 * multiset of its query parameters match a recording: the matching rule of the adapters' `test/fake-fetch.ts`.
 * Several recordings with one key are served in order, and the last is served again for any further request.
 *
 * A recording or a request that carries a token is refused. Before a recording is saved, its body is reduced as the
 * adapters' recorder reduces it, and it is refused when it holds a blocked field, an email address, or a row key
 * outside the mapping's requested columns and the portal's row identifier (requirement 31.6).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseMapping, type App, type Mapping } from "@civic-data-kit/core";
import { placeColumns, rowQueryFor, searchQueryFor } from "@civic-data-kit/adapters";
import { z } from "zod";
import { FixtureSchema, isTokenParameter, KEPT_HEADERS, reduceBody, requestKind, type Fixture } from "../../adapters/scripts/record-fixtures";
import { findEmails, findKeys } from "../../../scripts/privacy";
import { loadAppBundles } from "../server";

export { isTokenParameter, type Fixture } from "../../adapters/scripts/record-fixtures";

/** The recordings folder, from the repository root. */
export const RECORDINGS_DIR = "skeleton/ui/e2e/recordings";

/** A recording file name: three digits, from 001, in request order. */
export const RECORDING_FILE_RE = /^\d{3}\.json$/;

const MappingPathSchema = z.string().regex(/^cities\/[a-z0-9-]+\/[a-z0-9-]+\.mapping\.json$/, { message: "must be cities/<city>/<datasetKey>.mapping.json" });

/** `meta.json` of one journey. */
export const JourneyMetaSchema = z.strictObject({
  recordedAt: z.iso.datetime({ offset: true }),
  recordings: z.array(z.strictObject({ file: z.string().regex(RECORDING_FILE_RE), mapping: MappingPathSchema })),
});
export type JourneyMeta = z.infer<typeof JourneyMetaSchema>;

/** A recording that names its mapping. A journey's recordings never use the column-list form (decision 18). */
export type MappedFixture = Extract<Fixture, { mapping: string }>;

/** One mapping of the app, with its path from the repository root. */
export interface AppMapping {
  path: string;
  mapping: Mapping;
}

/** The app's mappings, as the app's build bundles them (`loadAppBundles`), with their file paths. */
export function appMappings(app: App, root: string): AppMapping[] {
  return loadAppBundles(app, root).flatMap((bundle) =>
    bundle.mappings.map((json) => {
      const parsed = parseMapping(json, "bundle");
      if (!parsed.ok) throw new Error(`a mapping of ${bundle.key} fails the mapping schema`);
      return { path: `cities/${bundle.key}/${parsed.value.datasetKey}.mapping.json`, mapping: parsed.value };
    }),
  );
}

/**
 * Where a mapping's dataset lives, read from its source block without choosing by portal type (only the adapters
 * do that, portal-adapters requirement 1.2): the address values give the portal's origin and the path every request
 * starts with; the other values (dataset, resource or layer IDs) identify the dataset in a request.
 */
interface SourceParts {
  origin: string;
  pathPrefix: string;
  ids: string[];
}

const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

function sourceParts(mapping: Mapping): SourceParts {
  let origin: string | undefined;
  let pathPrefix = "";
  const ids: string[] = [];
  for (const [key, value] of Object.entries(mapping.source)) {
    if (key === "portal" || key === "landingUrl") continue;
    const text = String(value);
    if (/^https:\/\//.test(text)) {
      const url = new URL(text);
      origin = url.origin;
      pathPrefix = url.pathname.replace(/\/$/, "");
    } else if (HOST_RE.test(text)) origin = `https://${text}`;
    else ids.push(text);
  }
  if (origin === undefined) throw new Error(`the source of ${mapping.city}/${mapping.datasetKey} names no portal address`);
  return { origin, pathPrefix, ids };
}

/** The origin of a mapping's portal. */
export function portalOrigin(mapping: Mapping): string {
  return sourceParts(mapping).origin;
}

/** Every portal origin of the app's mappings. */
export function portalOrigins(mappings: readonly AppMapping[]): Set<string> {
  return new Set(mappings.map((m) => portalOrigin(m.mapping)));
}

const tokens = (text: string): string[] => text.split(/[^A-Za-z0-9-]+/).filter((t) => t !== "");

/**
 * How a request names the dataset of `mapping`: `path` when every ID of the source is a word of the request's path
 * after the portal's own path, `query` when each is a whole query value or quoted inside one (such as a resource ID
 * in SQL), and `none` when the request is for another origin, path or dataset.
 */
export function requestMatch(url: URL, mapping: Mapping): "path" | "query" | "none" {
  const { origin, pathPrefix, ids } = sourceParts(mapping);
  if (url.origin !== origin) return "none";
  if (pathPrefix !== "" && url.pathname !== pathPrefix && !url.pathname.startsWith(`${pathPrefix}/`)) return "none";
  const pathWords = new Set(tokens(decodeURIComponent(url.pathname.slice(pathPrefix.length))));
  if (ids.every((id) => pathWords.has(id))) return "path";
  const values = [...url.searchParams.values()];
  if (ids.every((id) => values.some((v) => v === id || v.includes(`"${id}"`)))) return "query";
  return "none";
}

/** True when `url` is a request for the dataset of `mapping`, found by the source ID in the request. */
export function isRequestFor(url: URL, mapping: Mapping): boolean {
  return requestMatch(url, mapping) !== "none";
}

/**
 * The one mapping a request belongs to, or a problem when none or several match. A mapping named in the request's
 * path wins over one named only in its query, so layer 2 is not taken for layer 21 because a query value is "2".
 */
export function mappingFor(url: URL, mappings: readonly AppMapping[]): { ok: true; mapping: AppMapping } | { ok: false; problem: string } {
  const matched = mappings.map((m) => ({ m, how: requestMatch(url, m.mapping) }));
  const byPath = matched.filter((x) => x.how === "path");
  const found = byPath.length > 0 ? byPath : matched.filter((x) => x.how === "query");
  if (found.length === 1) return { ok: true, mapping: (found[0] as { m: AppMapping }).m };
  return { ok: false, problem: found.length === 0 ? `${url.origin}${url.pathname} belongs to no mapping of the app` : `${url.origin}${url.pathname} belongs to more than one mapping of the app` };
}

/** The query parameters of a URL as a sorted list of decoded name and value pairs (the adapters' `parameterMultiset`). */
export function parameterMultiset(url: URL): Array<[string, string]> {
  return [...url.searchParams.entries()].sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
}

/** The matching key of a request: method, origin, path and the multiset of its query parameters. */
export function requestKey(method: string, url: URL): string {
  return JSON.stringify([method.toUpperCase(), url.origin, url.pathname, parameterMultiset(url)]);
}

/** Why a request may not be sent or answered: a token in its URL or in the `X-App-Token` header. */
export function tokenProblem(url: URL, headers: Readonly<Record<string, string>>): string | undefined {
  const param = [...url.searchParams.keys()].find(isTokenParameter);
  if (param !== undefined) return `${url.origin}${url.pathname} carries the token parameter ${param}`;
  if (Object.keys(headers).some((h) => h.toLowerCase() === "x-app-token")) return `${url.origin}${url.pathname} carries an app token`;
  return undefined;
}

/** Answers requests from recordings, by the matching rule. Throws when a recording carries a token. */
export function createReplayer(recordings: readonly Fixture[]): { answer(method: string, url: URL): Fixture | undefined; uses: number[] } {
  const byKey = new Map<string, number[]>();
  recordings.forEach((f, i) => {
    const url = new URL(f.request.url);
    const problem = tokenProblem(url, {});
    if (problem !== undefined) throw new Error(`a recording is refused: ${problem}`);
    const key = requestKey(f.request.method, url);
    byKey.set(key, [...(byKey.get(key) ?? []), i]);
  });
  const served = new Map<string, number>();
  const uses = recordings.map(() => 0);
  return {
    uses,
    answer(method, url) {
      const key = requestKey(method, url);
      const candidates = byKey.get(key);
      if (candidates === undefined) return undefined;
      const n = served.get(key) ?? 0;
      served.set(key, n + 1);
      const index = candidates[Math.min(n, candidates.length - 1)] as number;
      uses[index] = (uses[index] ?? 0) + 1;
      return recordings[index];
    },
  };
}

/** The headers and body a replayed recording is answered with. Portals answer cross-origin reads, so the answer says so. */
export function replayResponse(fixture: Fixture): { status: number; headers: Record<string, string>; body: string | undefined } {
  const headers: Record<string, string> = { "access-control-allow-origin": "*" };
  for (const [name, value] of Object.entries(fixture.response.headers)) if (value !== undefined) headers[name] = value;
  const noBody = fixture.response.status === 204 || fixture.response.status === 205 || fixture.response.status === 304;
  return { status: fixture.response.status, headers, body: noBody ? undefined : JSON.stringify(fixture.response.body) };
}

/** The folder of one journey's recordings. */
export function journeyDir(root: string, app: App, journey: string): string {
  return join(root, ...RECORDINGS_DIR.split("/"), app, journey);
}

/** A journey name: lower-case letters and digits joined by single hyphens. */
export const JOURNEY_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The default journey name of a test: its spec file's name and its title, as lower-case words joined by hyphens. */
export function journeyName(specFile: string, title: string): string {
  const base = (specFile.split(/[\\/]/).pop() ?? specFile).replace(/\.spec\.ts$/, "");
  return `${base} ${title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** One journey's recordings, read and checked. A journey with no folder has none and no recorded time. */
export interface Journey {
  recordedAt?: string;
  recordings: MappedFixture[];
}

/**
 * Reads a journey's recordings. Throws, naming the file, when `meta.json` or a recording fails its schema, when the
 * files on disk and `meta.json` differ, when a recording names another mapping than `meta.json` says, and when a
 * recording carries a token.
 */
export function readJourney(root: string, app: App, journey: string): Journey {
  if (!JOURNEY_RE.test(journey)) throw new Error(`the journey name ${JSON.stringify(journey)} must be lower-case letters and digits joined by single hyphens`);
  const dir = journeyDir(root, app, journey);
  if (!existsSync(dir)) return { recordings: [] };
  const metaPath = join(dir, "meta.json");
  if (!existsSync(metaPath)) throw new Error(`${metaPath} is missing`);
  const meta = JourneyMetaSchema.safeParse(JSON.parse(readFileSync(metaPath, "utf8")));
  if (!meta.success) throw new Error(`${metaPath} fails its schema: ${meta.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  const onDisk = readdirSync(dir).filter((f) => f !== "meta.json").sort();
  const listed = meta.data.recordings.map((r) => r.file);
  if (JSON.stringify(onDisk) !== JSON.stringify([...listed].sort()) || new Set(listed).size !== listed.length) {
    throw new Error(`${dir} holds the files ${onDisk.join(", ") || "none"}, but meta.json lists ${listed.join(", ") || "none"}`);
  }
  const recordings = meta.data.recordings.map(({ file, mapping }) => {
    const path = join(dir, file);
    const parsed = FixtureSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
    if (!parsed.success) throw new Error(`${path} is not a recording: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
    if (!("mapping" in parsed.data)) throw new Error(`${path} names no mapping`);
    if (parsed.data.mapping !== mapping) throw new Error(`${path} names ${parsed.data.mapping}, but meta.json says ${mapping}`);
    const problem = tokenProblem(new URL(parsed.data.request.url), {});
    if (problem !== undefined) throw new Error(`${path} is refused: ${problem}`);
    return parsed.data;
  });
  return { recordedAt: meta.data.recordedAt, recordings };
}

/** The row keys a recording of `mapping` may hold: the requested columns and the portal's row identifiers. */
function allowedRowKeys(mapping: Mapping, objectIdFields: ReadonlySet<string>): Set<string> {
  return new Set([...placeColumns(mapping), ...rowQueryFor(mapping, []).columns, ...searchQueryFor(mapping, "a", 1).columns, ":id", "_id", ...objectIdFields]);
}

/** Collects one journey's recordings while it runs in record mode. */
export class JourneyRecorder {
  readonly fixtures: MappedFixture[] = [];
  readonly problems: string[] = [];
  private readonly objectIdFields = new Set<string>();

  constructor(private readonly recordedAt: string) {}

  /**
   * Reduces and checks one real response. Returns the body to answer the page with (the reduced one, so the journey
   * behaves as it will in replay), or undefined when the recording is refused; the problem is kept in `problems`.
   * Problems name the request's endpoint, never its query or a value.
   */
  add(request: { method: string; url: string; headers: Readonly<Record<string, string>> }, response: { status: number; headers: Readonly<Record<string, string>>; text: string }, mapping: AppMapping): MappedFixture | undefined {
    const url = new URL(request.url);
    const endpoint = `${request.method} ${url.origin}${url.pathname}`;
    const refuse = (why: string): undefined => {
      this.problems.push(`${endpoint}: ${why}`);
      return undefined;
    };
    const token = tokenProblem(url, request.headers);
    if (token !== undefined) return refuse("the request carries a token, so it is not saved");
    if (request.method !== "GET") return refuse("only GET requests are recorded");
    const kind = requestKind(url);
    if (kind === undefined) return refuse("the recorder cannot reduce this kind of request");
    let body: unknown;
    try {
      body = JSON.parse(response.text) as unknown;
    } catch {
      return refuse(`the body (HTTP ${response.status}) is not JSON`);
    }
    let reduced: ReturnType<typeof reduceBody>;
    try {
      reduced = reduceBody(kind, response.status, body);
    } catch (error) {
      return refuse(`the body does not have the shape the recorder reads (${error instanceof Error ? error.message : "unknown"})`);
    }
    if (reduced.objectIdField !== undefined) this.objectIdFields.add(reduced.objectIdField);
    const allowed = allowedRowKeys(mapping.mapping, this.objectIdFields);
    const outside = [...new Set(reduced.rows.flatMap((row) => Object.keys(row)).filter((k) => !allowed.has(k)))];
    const blocked = new Set(mapping.mapping.blockedFields);
    const problems = [
      ...outside.map((k) => `the row key ${JSON.stringify(k)} is outside the requested columns and the row identifier`),
      ...findKeys(reduced.body, blocked).map((at) => `the body holds the blocked field at ${at}`),
      ...findEmails(reduced.body).map((at) => `the body holds an email address at ${at}`),
    ];
    if (problems.length > 0) {
      for (const p of problems) refuse(p);
      return undefined;
    }
    const headers: Fixture["response"]["headers"] = {};
    const lower = new Map(Object.entries(response.headers).map(([k, v]) => [k.toLowerCase(), v]));
    for (const name of KEPT_HEADERS) {
      const value = lower.get(name);
      if (value !== undefined) headers[name] = value;
    }
    const fixture = FixtureSchema.parse({ recordedAt: this.recordedAt, mapping: mapping.path, request: { method: "GET", url: request.url }, response: { status: response.status, headers, body: reduced.body } }) as MappedFixture;
    this.fixtures.push(fixture);
    return fixture;
  }

  /** Replaces the journey's folder with the recordings made, when nothing was refused. Returns the files written. */
  save(root: string, app: App, journey: string): string[] {
    if (this.problems.length > 0) throw new Error(`the recordings of ${journey} are not saved:\n${this.problems.join("\n")}`);
    const dir = journeyDir(root, app, journey);
    rmSync(dir, { recursive: true, force: true });
    if (this.fixtures.length === 0) return [];
    mkdirSync(dir, { recursive: true });
    const meta: JourneyMeta = { recordedAt: this.recordedAt, recordings: [] };
    this.fixtures.forEach((fixture, i) => {
      const file = `${String(i + 1).padStart(3, "0")}.json`;
      writeFileSync(join(dir, file), `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
      meta.recordings.push({ file, mapping: fixture.mapping });
    });
    writeFileSync(join(dir, "meta.json"), `${JSON.stringify(JourneyMetaSchema.parse(meta), null, 2)}\n`, "utf8");
    return [...meta.recordings.map((r) => r.file), "meta.json"];
  }
}
