/**
 * @civic-data-kit/ui/server: the Node-only reader of an app's cities at build time (kit-ui C38, design.md "City data
 * at build time"). Route files call it in their server component while `next build` runs, and pass the result to a
 * screen as props, so the browser never asks for a city file. It sits outside `src/`, so nothing a page loads in the
 * browser imports it.
 */
import { basename, join } from "node:path";
import { parseLiveCity } from "@civic-data-kit/adapters";
import { parseCity, parseMapping, type App, type GlossaryEntry, type Problem } from "@civic-data-kit/core";
import { findRepoRoot, listCityKeys, loadCity, readJson } from "@civic-data-kit/core/cities";

export interface CityBundle {
  key: string;
  /** city.json as read and validated. */
  city: unknown;
  /** The app's mapping files, in datasetKey order. */
  mappings: unknown[];
  /** Reviewed entries for those datasets only. */
  glossary: GlossaryEntry[];
  /** Snapshot files of those datasets. */
  snapshots: Array<{ name: string; json: unknown }>;
}

function describe(problems: readonly Problem[]): string {
  return problems.map((p) => `  ${p.file ?? "(no file)"}${p.path === "" ? "" : ` at ${p.path}`}: ${p.message}`).join("\n");
}

/** Whether a city's city.json lists the app. Undefined when city.json cannot be read or is invalid. */
function listsApp(root: string, key: string, app: App): boolean | undefined {
  const file = join(root, "cities", key, "city.json");
  const json = readJson(root, file);
  if (!json.ok) return undefined;
  const city = parseCity(json.value);
  return city.ok ? city.value.apps.includes(app) : undefined;
}

/**
 * Every city of `cities/` whose `apps` lists the app, with the mappings whose `app` is the app, the reviewed glossary
 * entries of those datasets and their snapshot files, in city key order. Throws an `Error` that names each file and
 * problem when a city that lists the app, or whose city.json cannot be read, fails validation, or when a city that
 * lists the app has no dataset for it, so `next build` fails (requirement 3.4). Synchronous; reads only files under
 * `cities/` and makes no request.
 */
export function loadAppBundles(app: App, root: string = findRepoRoot(process.cwd())): CityBundle[] {
  const bundles: CityBundle[] = [];
  const failures: string[] = [];
  for (const key of listCityKeys(root)) {
    const included = listsApp(root, key, app);
    if (included === false) continue;
    const loaded = loadCity(root, key);
    if (!loaded.ok) {
      failures.push(`cities/${key}:\n${describe(loaded.problems)}`);
      continue;
    }
    const { city, glossary, datasets, snapshotFiles } = loaded.value;
    if (!city.apps.includes(app)) continue;

    const problems: Problem[] = [];
    // The city's files as a whole must pass the live driver's checks, and each mapping's datasetKey must equal its file name.
    const live = parseLiveCity(city, datasets.map((d) => d.mappingJson));
    if (!live.ok) {
      problems.push(...live.problems.map((p) => {
        const at = /^mappings\[(\d+)\]$/.exec(p.file ?? "");
        return at === null ? { ...p, file: p.file === "city" ? `cities/${key}/city.json` : p.file } : { ...p, file: datasets[Number(at[1])]?.mappingFile ?? p.file };
      }));
    }
    const kept: Array<{ datasetKey: string; json: unknown }> = [];
    for (const dataset of datasets) {
      const parsed = parseMapping(dataset.mappingJson, dataset.mappingFile);
      if (!parsed.ok) continue; // already reported by parseLiveCity
      if (parsed.value.datasetKey !== dataset.datasetKey) {
        problems.push({ file: dataset.mappingFile, path: "datasetKey", message: `is "${parsed.value.datasetKey}" but the file name gives "${dataset.datasetKey}"` });
      }
      if (parsed.value.app === app) kept.push({ datasetKey: dataset.datasetKey, json: dataset.mappingJson });
    }
    if (problems.length === 0 && kept.length === 0) {
      problems.push({ file: `cities/${key}/city.json`, path: "apps", message: `lists "${app}", but the city has no mapping whose app is "${app}"` });
    }
    if (problems.length > 0) {
      failures.push(`cities/${key}:\n${describe(problems)}`);
      continue;
    }
    kept.sort((a, b) => (a.datasetKey < b.datasetKey ? -1 : a.datasetKey > b.datasetKey ? 1 : 0));
    const keys = new Set(kept.map((k) => k.datasetKey));
    const snapshots: CityBundle["snapshots"] = [];
    for (const file of snapshotFiles) {
      const name = basename(file);
      if (!kept.some((k) => name.startsWith(`${k.datasetKey}.`))) continue;
      const json = readJson(root, join(root, file));
      // A snapshot that is not valid JSON is passed as such; the driver refuses it and reports it, as the file store does.
      snapshots.push({ name, json: json.ok ? json.value : undefined });
    }
    bundles.push({
      key,
      city,
      mappings: kept.map((k) => k.json),
      glossary: glossary.entries.filter((e) => e.reviewed && keys.has(e.datasetKey)),
      snapshots,
    });
  }
  if (failures.length > 0) throw new Error(`loadAppBundles("${app}"): the city files are invalid.\n${failures.join("\n")}`);
  return bundles;
}
