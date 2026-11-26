/**
 * @civic-data-kit/adapters/node: the Node.js-only parts (requirement 1.5): the snapshot file store, the snapshot file
 * writer and the city loader. The main entry point exports nothing from here, so it stays safe for browsers.
 */
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fail, KEY_RE, ok, type Problem, type Result } from "@civic-data-kit/core";
import { loadCity } from "@civic-data-kit/core/cities";
import { parseLiveCity, type LiveCity } from "./live-driver";
import { isSnapshotFileOf, serialiseSnapshot, SNAPSHOT_MAX_BYTES, snapshotFileName, utf8Length, type Snapshot, type SnapshotFile, type SnapshotStore } from "./snapshot";

/** The snapshots folder of a city: `cities/<city>/snapshots/` under `root`. */
function snapshotsDir(root: string, city: string): string {
  return join(root, "cities", city, "snapshots");
}

async function readJsonFile(path: string): Promise<unknown> {
  try {
    return JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, "")) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * A store over the snapshot files in `<root>/cities/<city>/snapshots/` (design.md, "Reading"). It lists the files
 * whose name starts with `<datasetKey>.` and ends in `.json`, in name order. A file that is not valid JSON is listed
 * with `json: undefined`. A city or dataset key that is not a key lists nothing, so no path leaves the folder.
 * It makes no request (requirement 10.8).
 */
export function fileSnapshotStore(root: string): SnapshotStore {
  return {
    async list(city, datasetKey): Promise<SnapshotFile[]> {
      if (!KEY_RE.test(city) || !KEY_RE.test(datasetKey)) return [];
      const dir = snapshotsDir(root, city);
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return [];
      }
      const names = entries
        .filter((e) => e.isFile() && isSnapshotFileOf(e.name, datasetKey))
        .map((e) => e.name)
        .sort();
      return Promise.all(names.map(async (name) => ({ name, json: await readJsonFile(join(dir, name)) })));
    },
  };
}

export interface WrittenSnapshot {
  /** `<datasetKey>.<YYYY-MM-DD>.json`. */
  name: string;
  path: string;
  /** The size of the file in bytes. */
  bytes: number;
}

/**
 * Writes a snapshot to `<root>/cities/<city>/snapshots/<name>` (design.md, "Making and refreshing a snapshot",
 * step 10): the text of `serialiseSnapshot` goes to `<name>.tmp`, which is then renamed to `<name>`, replacing a file
 * of that name. Throws, and writes nothing, for a snapshot that fails the schema or whose text is larger than
 * `SNAPSHOT_MAX_BYTES` (requirement 11.7).
 */
export function writeSnapshotFile(root: string, snapshot: Snapshot): WrittenSnapshot {
  const text = serialiseSnapshot(snapshot);
  const bytes = utf8Length(text);
  if (bytes > SNAPSHOT_MAX_BYTES) {
    throw new Error(`writeSnapshotFile: the snapshot is ${bytes} bytes, which exceeds the ${SNAPSHOT_MAX_BYTES}-byte (10 MB) limit for snapshots committed to Git.`);
  }
  const dir = snapshotsDir(root, snapshot.city);
  const name = snapshotFileName(snapshot.datasetKey, snapshot.takenAt);
  const path = join(dir, name);
  const temporary = `${path}.tmp`;
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(temporary, text, "utf8");
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  return { name, path, bytes };
}

/**
 * Reads a city for the live driver from `<root>/cities/<key>/` with core's `loadCity`, and validates it with
 * `parseLiveCity`. Each mapping's `datasetKey` must equal its file name. Problems name the files.
 */
export function loadLiveCity(root: string, key: string): Result<LiveCity> {
  if (!KEY_RE.test(key)) return fail([{ path: "", message: `"${key}" is not a city key: lower-case letters and digits joined by single hyphens` }]);
  const loaded = loadCity(root, key);
  if (!loaded.ok) return fail(loaded.problems);
  const { datasets } = loaded.value;
  const files = (problems: Problem[]): Problem[] =>
    problems.map((p) => {
      const at = /^mappings\[(\d+)\]$/.exec(p.file ?? "");
      return at === null ? p : { ...p, file: datasets[Number(at[1])]?.mappingFile ?? p.file };
    });
  const parsed = parseLiveCity(loaded.value.city, datasets.map((d) => d.mappingJson));
  if (!parsed.ok) return fail(files(parsed.problems));
  const problems: Problem[] = [];
  parsed.value.mappings.forEach((m, i) => {
    const dataset = datasets[i];
    if (dataset !== undefined && m.datasetKey !== dataset.datasetKey) problems.push({ file: dataset.mappingFile, path: "datasetKey", message: `is "${m.datasetKey}" but the file name gives "${dataset.datasetKey}"` });
  });
  return problems.length > 0 ? fail(problems) : ok(parsed.value);
}
