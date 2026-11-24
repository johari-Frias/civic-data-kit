/**
 * The privacy check behind `pnpm check:privacy`. It looks for personal data in
 * everything saved under cities/: fixtures, snapshots and mapping files.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { columnReferences, parseMapping } from "@civic-data-kit/core";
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
const EMAIL_RE = /[^\s@"]+@[^\s@"]+\.[A-Za-z]{2,}/;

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

/** Paths of every string value in `value` that contains an email address. */
export function findEmails(value: unknown, path = ""): string[] {
  if (typeof value === "string") return EMAIL_RE.test(value) ? [path] : [];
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

/** Runs every privacy check over cities/ under `root`. */
export function checkPrivacy(root: string): Finding[] {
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
        if (!Array.isArray(json.value)) continue;
        for (const column of json.value as Array<{ fieldName?: unknown; name?: unknown; dataTypeName?: unknown }>) {
          const fieldName = typeof column.fieldName === "string" ? column.fieldName : "";
          const display = typeof column.name === "string" ? column.name : "";
          const type = typeof column.dataTypeName === "string" ? column.dataTypeName : "";
          if (info.blocked.has(fieldName) || info.reviewed.has(fieldName)) continue;
          const why = looksPersonal(fieldName) || looksPersonal(display) ? "looks personal" : looksFreeText(fieldName, display, type) ? "is free text" : undefined;
          if (why !== undefined) {
            findings.push({
              file,
              dataset: datasetKey,
              message: `column "${fieldName}" (${display}) ${why}. Add it to blockedFields, or to privacyReview with the reason it holds no personal data.`,
            });
          }
        }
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
