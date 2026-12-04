/**
 * The privacy check behind `pnpm check:privacy`. It looks for personal data in
 * everything saved under cities/ (fixtures, snapshots and mapping files), in the
 * adapter fixtures under skeleton/adapters/test/fixtures/, and in the recorded portal
 * responses of the end-to-end journeys under skeleton/ui/e2e/recordings/ (kit-ui C43).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join, sep } from "node:path";
import { columnReferences, parseMapping, SourceSchema } from "@civic-data-kit/core";
import { readJson, repoPath } from "@civic-data-kit/core/cities";

export interface Finding {
  file: string;
  dataset?: string;
  message: string;
}

const PERSON_WORDS = new Set([
  "owner", "respondent", "licensee", "operator", "inspector", "complainant", "tenant", "landlord", "agent", "officer",
  "applicant", "contractor", "defendant", "plaintiff", "person", "contact", "phone", "telephone", "fax", "email",
  "signature", "firstname", "lastname", "fullname", "surname", "apartment", "apt", "suite",
]);
const NAME_PARTNERS = new Set(["first", "last", "full", "middle", "given", "family", "owner", "contact", "person"]);
/** Free-text columns can embed anything an inspector typed, so each needs a decision. */
const FREE_TEXT_WORDS = new Set(["description", "comment", "comments", "note", "notes", "remark", "remarks", "narrative", "details"]);
/** What counts as an email address. `holdsEmail` applies it in linear time. */
export const EMAIL_RE = /[^\s@"]+@[^\s@"]+\.[A-Za-z]{2,}/;

/** Lower-case word tokens, split at non-letters and at lower-to-upper case changes. */
export function nameTokens(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z]+/)
    .filter((t) => t !== "")
    .map((t) => t.toLowerCase());
}

/** True when a column name suggests a person or contact details. */
export function looksPersonal(text: string): boolean {
  const tokens = nameTokens(text);
  if (tokens.length === 1 && tokens[0] === "name") return true;
  return tokens.some(
    (t, i) => PERSON_WORDS.has(t) || (t === "name" && (NAME_PARTNERS.has(tokens[i - 1] ?? "") || NAME_PARTNERS.has(tokens[i + 1] ?? ""))),
  );
}

/** True for a free-text column whose name says it describes or comments on something. */
export function looksFreeText(fieldName: string, displayName: string, dataTypeName: string): boolean {
  if (dataTypeName !== "text") return false;
  if (/description|comment|remark|narrative/i.test(`${fieldName} ${displayName}`)) return true;
  return [...nameTokens(fieldName), ...nameTokens(displayName)].some((t) => FREE_TEXT_WORDS.has(t));
}

/** Paths of every object key in `value` that matches one of `keys`, compared without regard to case. */
export function findKeys(value: unknown, keys: ReadonlySet<string>, path = ""): string[] {
  const lower = new Set([...keys].map((k) => k.toLowerCase()));
  const walk = (v: unknown, at: string): string[] => {
    if (Array.isArray(v)) return v.flatMap((item, i) => walk(item, `${at}[${i}]`));
    if (typeof v !== "object" || v === null) return [];
    return Object.entries(v).flatMap(([k, child]) => {
      const here = at === "" ? k : `${at}.${k}`;
      return [...(lower.has(k.toLowerCase()) ? [here] : []), ...walk(child, here)];
    });
  };
  return walk(value, path);
}

/** A character an address may hold on either side of its `@`, as in `EMAIL_RE`. */
const ADDRESS_CHAR_RE = /[^\s@"]/;
const DOMAIN_END_RE = /\.[A-Za-z]{2}/;

/**
 * True when `text` holds an email address: exactly `EMAIL_RE.test(text)`, in time linear in the length of the text.
 * `EMAIL_RE` itself backtracks over every start position, which takes about 40 ms for a 10 000-character value, and
 * snapshots of up to 10 MB are checked (portal-adapters design, "Making and refreshing a snapshot", step 8).
 * A match needs an address character before an `@`, and after it a run of address characters that holds a dot,
 * with at least one character before the dot and two letters after it.
 */
export function holdsEmail(text: string): boolean {
  let at = text.indexOf("@");
  while (at !== -1) {
    if (at > 0 && ADDRESS_CHAR_RE.test(text[at - 1] as string)) {
      let end = at + 1;
      while (end < text.length && ADDRESS_CHAR_RE.test(text[end] as string)) end += 1;
      if (DOMAIN_END_RE.test(text.slice(at + 2, end))) return true;
      at = text.indexOf("@", end);
    } else at = text.indexOf("@", at + 1);
  }
  return false;
}

/** Paths of every string value in `value` that contains an email address. */
export function findEmails(value: unknown, path = ""): string[] {
  if (typeof value === "string") return holdsEmail(value) ? [path] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findEmails(v, `${path}[${i}]`));
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([k, v]) => findEmails(v, path === "" ? k : `${path}.${k}`));
}

function jsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((entry) => {
      const path = join(dir, entry);
      return statSync(path).isDirectory() ? jsonFiles(path) : entry.endsWith(".json") ? [path] : [];
    });
}

interface DatasetInfo {
  blocked: Set<string>;
  reviewed: Set<string>;
}

/** The personal-looking and free-text rules for a saved column list, against its mapping's blocked and reviewed columns. */
function columnListFindings(file: string, dataset: string, columns: unknown, info: DatasetInfo): Finding[] {
  if (!Array.isArray(columns)) return [{ file, dataset, message: "must be an array of { fieldName, name, dataTypeName }" }];
  const findings: Finding[] = [];
  for (const column of columns as Array<{ fieldName?: unknown; name?: unknown; dataTypeName?: unknown }>) {
    const fieldName = typeof column.fieldName === "string" ? column.fieldName : "";
    const display = typeof column.name === "string" ? column.name : "";
    const type = typeof column.dataTypeName === "string" ? column.dataTypeName : "";
    if (info.blocked.has(fieldName) || info.reviewed.has(fieldName)) continue;
    const why = looksPersonal(fieldName) || looksPersonal(display) ? "looks personal" : looksFreeText(fieldName, display, type) ? "is free text" : undefined;
    if (why !== undefined) {
      findings.push({
        file,
        dataset,
        message: `column "${fieldName}" (${display}) ${why}. Add it to blockedFields, or to privacyReview with the reason it holds no personal data.`,
      });
    }
  }
  return findings;
}

/** Runs every privacy check over `cities/`, the adapter fixtures and the end-to-end recordings under `root`. */
export function checkPrivacy(root: string): Finding[] {
  return [...checkCities(root), ...checkAdapterFixtures(root), ...checkE2eRecordings(root)];
}

/** The adapter fixtures folder, from the repository root (portal-adapters design, "Recorded fixtures"). */
export const ADAPTER_FIXTURES_DIR = "skeleton/adapters/test/fixtures";

const MAPPING_PATH_RE = /^[A-Za-z0-9_.\-/]+\.mapping\.json$/;

/** The blocked and reviewed columns of the mapping a fixture names by its path from the repository root. */
function namedMapping(root: string, mappingPath: unknown): { info: DatasetInfo; dataset: string } | { problem: string } {
  if (typeof mappingPath !== "string") return { problem: "names no mapping, so its blocked fields are unknown" };
  if (!MAPPING_PATH_RE.test(mappingPath) || mappingPath.split("/").includes("..") || mappingPath.startsWith("/")) {
    return { problem: `names the mapping ${JSON.stringify(mappingPath)}, which is not a path to a .mapping.json file in the repository, so its blocked fields are unknown` };
  }
  const json = readJson(root, join(root, ...mappingPath.split("/")));
  if (!json.ok) return { problem: `names the mapping ${mappingPath}, which cannot be read, so its blocked fields are unknown: ${json.problem.message}` };
  const parsed = parseMapping(json.value, mappingPath);
  if (!parsed.ok) return { problem: `names the mapping ${mappingPath}, which does not match the mapping schema, so its blocked fields cannot be trusted` };
  const m = parsed.value;
  return { info: { blocked: new Set(m.blockedFields), reviewed: new Set((m.privacyReview ?? []).map((r) => r.column)) }, dataset: m.datasetKey };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The blocked columns that apply to a plan entry or a recording: those of the mapping it names, or, for a column-list
 * entry and its recordings (portal-adapters decision 18), its own `blockedFields`. Naming both is refused, because it
 * would be unclear which apply.
 */
function appliedBlocked(root: string, value: unknown): { info: DatasetInfo; dataset?: string } | { problem: string } {
  const o = isObject(value) ? value : {};
  const hasMapping = Object.hasOwn(o, "mapping");
  if (!Object.hasOwn(o, "blockedFields")) return namedMapping(root, o.mapping);
  if (hasMapping) return { problem: "names both a mapping and blockedFields, so it is unclear which blocked fields apply" };
  const list = o.blockedFields;
  if (!Array.isArray(list) || !list.every((c) => typeof c === "string" && c !== "")) {
    return { problem: "has blockedFields that is not a list of column names, so its blocked fields are unknown" };
  }
  return { info: { blocked: new Set(list as string[]), reviewed: new Set() } };
}

/** Identifier-like words in a text, for matching blocked field names in URLs and plan arguments. */
function words(text: string): string[] {
  return text.split(/[^A-Za-z0-9_]+/).filter((w) => w !== "");
}

function namedBlockedFields(texts: readonly string[], blocked: ReadonlySet<string>): string[] {
  const lower = new Map([...blocked].map((b) => [b.toLowerCase(), b]));
  const found = new Set<string>();
  for (const text of texts) for (const w of words(text)) if (lower.has(w.toLowerCase())) found.add(lower.get(w.toLowerCase()) as string);
  return [...found].sort();
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(strings);
  return [];
}

/**
 * The checks over `skeleton/adapters/test/fixtures/`: every recorded fixture must name a mapping that passes
 * the schema, or carry the `blockedFields` of the column-list entry that made it (portal-adapters decision 18);
 * its body must hold no blocked key and no email address; its URL must not name a blocked field or carry a token
 * parameter. The test mappings in `mappings/` must pass the schema, and each column list beside them is checked
 * with the personal-looking and free-text rules. `plan.json` entries must name a mapping that passes the schema,
 * or be a `listColumns` entry with a valid source block and its own `blockedFields`, and must not name a blocked
 * field or hold an email address.
 */
export function checkAdapterFixtures(root: string): Finding[] {
  const dir = join(root, ...ADAPTER_FIXTURES_DIR.split("/"));
  if (!existsSync(dir)) return [];
  const findings: Finding[] = [];
  const mappingsDir = join(dir, "mappings");
  const planPath = join(dir, "plan.json");

  for (const path of jsonFiles(mappingsDir)) {
    const file = repoPath(root, path);
    const name = basename(path);
    if (name.endsWith(".mapping.json")) {
      const json = readJson(root, path);
      if (!json.ok) {
        findings.push({ file, message: `cannot be read, so its blocked fields are unknown: ${json.problem.message}` });
        continue;
      }
      const parsed = parseMapping(json.value, file);
      if (!parsed.ok) {
        const detail = parsed.problems.map((p) => `${p.path}: ${p.message}`).join("; ");
        findings.push({ file, message: `does not match the mapping schema, so its blocked fields cannot be trusted (${detail})` });
      }
    } else if (name.endsWith(".columns.json")) {
      const mappingPath = repoPath(root, join(path, "..", `${name.slice(0, -".columns.json".length)}.mapping.json`));
      const named = namedMapping(root, mappingPath);
      if ("problem" in named) {
        findings.push({ file, message: `belongs to no valid mapping file beside it, so its blocked fields are unknown (it ${named.problem})` });
        continue;
      }
      const json = readJson(root, path);
      if (!json.ok) findings.push({ file, dataset: named.dataset, message: json.problem.message });
      else findings.push(...columnListFindings(file, named.dataset, json.value, named.info));
    } else {
      findings.push({ file, message: "is neither a mapping file nor a column list" });
    }
  }

  if (existsSync(planPath)) {
    const file = repoPath(root, planPath);
    const json = readJson(root, planPath);
    const entries = json.ok && typeof json.value === "object" && json.value !== null ? (json.value as { entries?: unknown }).entries : undefined;
    if (!json.ok) findings.push({ file, message: json.problem.message });
    else if (!Array.isArray(entries)) findings.push({ file, message: "must hold an entries list" });
    else {
      entries.forEach((entry: unknown, i) => {
        const applied = appliedBlocked(root, entry);
        if ("problem" in applied) {
          findings.push({ file, message: `entries[${i}] ${applied.problem}` });
          return;
        }
        const { mapping: _mapping, blockedFields: _blocked, ...args } = entry as Record<string, unknown>;
        if (Object.hasOwn(entry as object, "blockedFields") && (args.operation !== "listColumns" || !SourceSchema.safeParse(args.source).success)) {
          findings.push({ file, message: `entries[${i}] gives blockedFields in place of a mapping, which only a listColumns entry with a valid source block may do` });
        }
        const at = (message: string): Finding => (applied.dataset === undefined ? { file, message } : { file, dataset: applied.dataset, message });
        for (const field of namedBlockedFields(strings(args), applied.info.blocked)) findings.push(at(`entries[${i}] names blocked field "${field}"`));
      });
      for (const at of findEmails(entries, "entries")) findings.push({ file, message: `contains an email address at ${at}` });
    }
  }

  for (const path of jsonFiles(dir)) {
    if (path === planPath || path.startsWith(`${mappingsDir}${sep}`)) continue;
    findings.push(...recordingFindings(root, path, { allowBlockedFields: true }));
  }
  return findings;
}

/**
 * The checks over one recorded request and response: it must name a mapping that passes the schema (or, where
 * `allowBlockedFields`, carry the `blockedFields` of a column-list entry); its body must hold no blocked key and no
 * email address; its URL must not name a blocked field or carry a token parameter. Where `noTokenKeys`, no key in
 * it may name a token either, such as an `X-App-Token` header.
 */
function recordingFindings(root: string, path: string, options: { allowBlockedFields: boolean; noTokenKeys?: boolean }): Finding[] {
  const findings: Finding[] = [];
  const file = repoPath(root, path);
  const json = readJson(root, path);
  if (!json.ok) return [{ file, message: json.problem.message }];
  const fixture = json.value as { request?: { url?: unknown } } | null;
  if (!options.allowBlockedFields && isObject(json.value) && Object.hasOwn(json.value, "blockedFields")) {
    return [{ file, message: "gives blockedFields in place of a mapping, which only an adapter fixture of a column-list entry may do" }];
  }
  const applied = appliedBlocked(root, json.value);
  if ("problem" in applied) return [{ file, message: applied.problem }];
  const finding = (message: string): Finding => (applied.dataset === undefined ? { file, message } : { file, dataset: applied.dataset, message });
  for (const at of findKeys(json.value, applied.info.blocked)) findings.push(finding(`contains blocked field at ${at}`));
  for (const at of findEmails(json.value)) findings.push(finding(`contains an email address at ${at}`));
  if (options.noTokenKeys === true) for (const at of tokenKeys(json.value)) findings.push(finding(`carries a token at ${at}`));
  let url: URL | undefined;
  try {
    url = typeof fixture?.request?.url === "string" ? new URL(fixture.request.url) : undefined;
  } catch {
    url = undefined;
  }
  if (url === undefined) {
    findings.push(finding("has no valid request URL"));
    return findings;
  }
  const params = [...url.searchParams.entries()];
  for (const [name] of params) if (/token/i.test(name)) findings.push(finding(`its URL carries the token parameter ${name}`));
  for (const field of namedBlockedFields(params.flatMap(([n, v]) => [n, v]), applied.info.blocked)) findings.push(finding(`its URL names blocked field "${field}"`));
  return findings;
}

/** Paths of every object key in `value` whose name says it holds a token. */
function tokenKeys(value: unknown, at = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => tokenKeys(v, `${at}[${i}]`));
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([k, v]) => {
    const here = at === "" ? k : `${at}.${k}`;
    return [...(/token/i.test(k) ? [here] : []), ...tokenKeys(v, here)];
  });
}

/** The recorded portal responses of the end-to-end journeys, from the repository root (kit-ui C43). */
export const E2E_RECORDINGS_DIR = "skeleton/ui/e2e/recordings";

/**
 * The checks over `skeleton/ui/e2e/recordings/` (kit-ui C43): every recording names a mapping that passes the
 * schema, holds no blocked field and no email address, and carries no token, as the adapter fixtures; a journey's
 * `meta.json` holds no email address and no token. A recording may not use the column-list form.
 */
export function checkE2eRecordings(root: string): Finding[] {
  const dir = join(root, ...E2E_RECORDINGS_DIR.split("/"));
  if (!existsSync(dir)) return [];
  const findings: Finding[] = [];
  for (const path of jsonFiles(dir)) {
    if (basename(path) !== "meta.json") {
      findings.push(...recordingFindings(root, path, { allowBlockedFields: false, noTokenKeys: true }));
      continue;
    }
    const file = repoPath(root, path);
    const json = readJson(root, path);
    if (!json.ok) {
      findings.push({ file, message: json.problem.message });
      continue;
    }
    for (const at of findEmails(json.value)) findings.push({ file, message: `contains an email address at ${at}` });
    for (const at of tokenKeys(json.value)) findings.push({ file, message: `carries a token at ${at}` });
  }
  return findings;
}

/** The checks over `cities/`. */
function checkCities(root: string): Finding[] {
  const findings: Finding[] = [];
  const citiesDir = join(root, "cities");
  if (!existsSync(citiesDir)) return findings;

  for (const key of readdirSync(citiesDir).sort()) {
    const dir = join(citiesDir, key);
    if (!statSync(dir).isDirectory()) continue;
    const datasets = new Map<string, DatasetInfo>();

    for (const name of readdirSync(dir).filter((f) => f.endsWith(".mapping.json")).sort()) {
      const datasetKey = name.slice(0, -".mapping.json".length);
      const path = join(dir, name);
      const file = repoPath(root, path);
      const json = readJson(root, path);
      if (!json.ok) {
        findings.push({ file, dataset: datasetKey, message: `cannot be read, so its blocked fields are unknown: ${json.problem.message}` });
        continue;
      }
      const parsed = parseMapping(json.value, file);
      if (!parsed.ok) {
        const detail = parsed.problems.map((p) => `${p.path}: ${p.message}`).join("; ");
        findings.push({ file, dataset: datasetKey, message: `does not match the mapping schema, so its blocked fields cannot be trusted (${detail})` });
        continue;
      }
      const m = parsed.value;
      const blocked = new Set(m.blockedFields);
      datasets.set(datasetKey, { blocked, reviewed: new Set((m.privacyReview ?? []).map((r) => r.column)) });
      for (const ref of columnReferences(m)) {
        if (blocked.has(ref.column)) findings.push({ file, dataset: datasetKey, message: `${ref.path} refers to blocked field "${ref.column}"` });
      }
    }

    const fixturesDir = join(dir, "fixtures");
    for (const path of jsonFiles(fixturesDir)) {
      const file = repoPath(root, path);
      const name = basename(path);
      const datasetKey = [...datasets.keys()].filter((k) => name.startsWith(`${k}.`)).sort((a, b) => b.length - a.length)[0];
      if (datasetKey === undefined) {
        findings.push({ file, message: "belongs to no mapping file, so its blocked fields are unknown" });
        continue;
      }
      const info = datasets.get(datasetKey) as DatasetInfo;
      const json = readJson(root, path);
      if (!json.ok) {
        findings.push({ file, dataset: datasetKey, message: json.problem.message });
        continue;
      }
      if (name === `${datasetKey}.columns.json`) {
        if (Array.isArray(json.value)) findings.push(...columnListFindings(file, datasetKey, json.value, info));
        continue;
      }
      for (const at of findKeys(json.value, info.blocked)) findings.push({ file, dataset: datasetKey, message: `contains blocked field at ${at}` });
      for (const at of findEmails(json.value)) findings.push({ file, dataset: datasetKey, message: `contains an email address at ${at}` });
    }

    for (const path of jsonFiles(join(dir, "snapshots"))) {
      const file = repoPath(root, path);
      const name = basename(path);
      const datasetKey = [...datasets.keys()].filter((k) => name.startsWith(`${k}.`)).sort((a, b) => b.length - a.length)[0];
      if (datasetKey === undefined) {
        findings.push({ file, message: "matches no dataset. Name snapshots <datasetKey>.<anything>.json." });
        continue;
      }
      const json = readJson(root, path);
      if (!json.ok) {
        findings.push({ file, dataset: datasetKey, message: json.problem.message });
        continue;
      }
      const info = datasets.get(datasetKey) as DatasetInfo;
      for (const at of findKeys(json.value, info.blocked)) findings.push({ file, dataset: datasetKey, message: `contains blocked field at ${at}` });
      for (const at of findEmails(json.value)) findings.push({ file, dataset: datasetKey, message: `contains an email address at ${at}` });
    }
  }
  return findings;
}
