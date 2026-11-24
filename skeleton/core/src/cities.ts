/**
 * Node-only loader for the `cities/` folder. Not part of the browser-safe entry point.
 * Import it as `@civic-data-kit/core/cities`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { parseCity, type City } from "./city";
import { parseGlossary, type Glossary } from "./glossary";
import type { Column } from "./mapping";
import { fail, inFile, ok, type Problem, type Result } from "./result";
import type { RawRow } from "./values";

export interface LoadedDataset {
  /** The dataset key from the file name `<datasetKey>.mapping.json`. */
  datasetKey: string;
  mappingFile: string;
  mappingJson: unknown;
  columns: Column[];
  sample: RawRow[];
  /** Missing or unreadable files for this dataset. */
  problems: Problem[];
}

export interface LoadedCity {
  root: string;
  dir: string;
  city: City;
  glossary: Glossary;
  datasets: LoadedDataset[];
  /** Paths of snapshot files, relative to the repository root, with forward slashes. */
  snapshotFiles: string[];
  /** Paths of column-list files, keyed by dataset key, relative to the repository root. */
  columnFiles: Record<string, string>;
}

const MAPPING_SUFFIX = ".mapping.json";

/** The nearest folder at or above `from` that holds pnpm-workspace.yaml. */
export function findRepoRoot(from: string): string {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`findRepoRoot: no pnpm-workspace.yaml at or above ${from}`);
    dir = parent;
  }
}

/** Repository-relative path with forward slashes. */
export function repoPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

/** Keys of every folder under `cities/` that holds a city.json, sorted. */
export function listCityKeys(root: string): string[] {
  const citiesDir = join(root, "cities");
  if (!existsSync(citiesDir)) return [];
  return readdirSync(citiesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(citiesDir, d.name, "city.json")))
    .map((d) => d.name)
    .sort();
}

type JsonRead = { ok: true; value: unknown } | { ok: false; problem: Problem };

export function readJson(root: string, path: string): JsonRead {
  const file = repoPath(root, path);
  if (!existsSync(path)) return { ok: false, problem: { file, path: "", message: "file is missing" } };
  try {
    const text = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    return { ok: false, problem: { file, path: "", message: `is not valid JSON: ${error instanceof Error ? error.message : String(error)}` } };
  }
}

function listJsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...listJsonFiles(path));
    else if (entry.endsWith(".json")) out.push(path);
  }
  return out;
}

function isColumnList(value: unknown): value is Column[] {
  return (
    Array.isArray(value) &&
    value.every(
      (c) => typeof c === "object" && c !== null && typeof (c as Column).fieldName === "string" && typeof (c as Column).name === "string",
    )
  );
}

function isRowList(value: unknown): value is RawRow[] {
  return Array.isArray(value) && value.every((r) => typeof r === "object" && r !== null && !Array.isArray(r));
}

/** Reads and validates one city folder. */
export function loadCity(root: string, key: string): Result<LoadedCity> {
  const dir = join(root, "cities", key);
  const problems: Problem[] = [];

  const cityFile = join(dir, "city.json");
  const cityJson = readJson(root, cityFile);
  let city: City | undefined;
  if (!cityJson.ok) problems.push(cityJson.problem);
  else {
    const parsed = parseCity(cityJson.value, repoPath(root, cityFile));
    if (!parsed.ok) problems.push(...parsed.problems);
    else if (parsed.value.key !== key) {
      problems.push({ file: repoPath(root, cityFile), path: "key", message: `is "${parsed.value.key}" but the folder is "${key}"` });
    } else city = parsed.value;
  }

  const glossaryFile = join(dir, "glossary.json");
  const glossaryJson = readJson(root, glossaryFile);
  let glossary: Glossary | undefined;
  if (!glossaryJson.ok) problems.push(glossaryJson.problem);
  else {
    const parsed = parseGlossary(glossaryJson.value, repoPath(root, glossaryFile));
    if (!parsed.ok) problems.push(...parsed.problems);
    else if (parsed.value.city !== key) {
      problems.push({ file: repoPath(root, glossaryFile), path: "city", message: `is "${parsed.value.city}" but the folder is "${key}"` });
    } else glossary = parsed.value;
  }

  const datasets: LoadedDataset[] = [];
  const columnFiles: Record<string, string> = {};
  const mappingFiles = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(MAPPING_SUFFIX)).sort() : [];
  for (const name of mappingFiles) {
    const datasetKey = name.slice(0, -MAPPING_SUFFIX.length);
    const mappingPath = join(dir, name);
    const dataset: LoadedDataset = { datasetKey, mappingFile: repoPath(root, mappingPath), mappingJson: undefined, columns: [], sample: [], problems: [] };
    const mapping = readJson(root, mappingPath);
    if (mapping.ok) dataset.mappingJson = mapping.value;
    else dataset.problems.push(mapping.problem);

    const columnsPath = join(dir, "fixtures", `${datasetKey}.columns.json`);
    columnFiles[datasetKey] = repoPath(root, columnsPath);
    const columns = readJson(root, columnsPath);
    if (!columns.ok) dataset.problems.push(columns.problem);
    else if (!isColumnList(columns.value)) {
      dataset.problems.push({ file: repoPath(root, columnsPath), path: "", message: "must be an array of { fieldName, name, dataTypeName }" });
    } else dataset.columns = columns.value;

    const samplePath = join(dir, "fixtures", `${datasetKey}.sample.json`);
    const sample = readJson(root, samplePath);
    if (!sample.ok) dataset.problems.push(sample.problem);
    else if (!isRowList(sample.value)) dataset.problems.push({ file: repoPath(root, samplePath), path: "", message: "must be an array of row objects" });
    else dataset.sample = sample.value;

    datasets.push(dataset);
  }

  if (city === undefined || glossary === undefined) return fail(problems);
  const snapshotFiles = listJsonFiles(join(dir, "snapshots")).map((p) => repoPath(root, p));
  return problems.length > 0 ? fail(inFile(problems, repoPath(root, dir))) : ok({ root, dir, city, glossary, datasets, snapshotFiles, columnFiles });
}
