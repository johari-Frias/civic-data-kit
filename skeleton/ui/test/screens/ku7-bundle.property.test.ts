/**
 * kit-ui task 3.2, property KU7 (requirements 3.1 to 3.5): for any set of city folders, `loadAppBundles(app)` returns
 * exactly the cities whose `apps` lists the app, exactly their mappings for the app, only the reviewed glossary entries
 * of those datasets and exactly the snapshot files of those datasets; a city that lists the app and has an invalid
 * mapping, or no mapping for the app, fails with its file named.
 *
 * The folders are built in a temporary directory from the real New York files, with the city key changed.
 */
import fc from "fast-check";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadAppBundles } from "../../server";

const RUNS = { numRuns: 200 } as const;
const nycDir = join(import.meta.dirname, "..", "..", "..", "..", "cities", "nyc");
const cache = new Map<string, unknown>();
/** The New York files are read once; every run copies them. */
function readNyc(path: string): unknown {
  if (!cache.has(path)) cache.set(path, JSON.parse(readFileSync(join(nycDir, path), "utf8")));
  return cache.get(path);
}

const APPS = ["lease-check", "inspection-finder"] as const;
type AppKey = (typeof APPS)[number];
const TEMPLATES = ["housing-complaints", "housing-violations", "restaurant-inspections"] as const;
type Template = (typeof TEMPLATES)[number];
const mappingApp = (t: Template): AppKey => (readNyc(`${t}.mapping.json`) as { app: AppKey }).app;

interface GlossaryTemplate {
  datasetKey: string;
  category: string;
  plain: { en: string; es: string };
  sourceText: string;
  reviewedBy: string;
  reviewed: boolean;
}
const glossaryTemplate = (readNyc("glossary.json") as { entries: GlossaryTemplate[] }).entries;

interface CitySpec {
  key: string;
  apps: AppKey[];
  datasets: Template[];
  /** Index into glossaryTemplate → reviewed. Only entries of the city's datasets are written. */
  reviewed: boolean[];
  /** Snapshot file names, as `<prefix>.<date>.json`. */
  snapshots: Array<{ prefix: string; date: string }>;
  /** One mapping file is made invalid. */
  broken: Template | undefined;
}

const citySpec = (key: string): fc.Arbitrary<CitySpec> =>
  fc
    .record({
      apps: fc.subarray([...APPS], { minLength: 1 }),
      datasets: fc.subarray([...TEMPLATES]),
      reviewed: fc.array(fc.boolean(), { minLength: glossaryTemplate.length, maxLength: glossaryTemplate.length }),
      snapshots: fc.uniqueArray(
        fc.record({ prefix: fc.constantFrom<string>(...TEMPLATES, "other-dataset", "housing"), date: fc.constantFrom("2026-11-26", "2026-12-01") }),
        { maxLength: 5, selector: (s) => `${s.prefix}.${s.date}` },
      ),
      brokenPick: fc.option(fc.nat({ max: 2 }), { freq: 4 }),
    })
    .map(({ apps, datasets, reviewed, snapshots, brokenPick }) => ({
      key,
      apps,
      datasets,
      reviewed,
      snapshots,
      broken: brokenPick === null ? undefined : datasets[brokenPick % Math.max(1, datasets.length)],
    }));

const KEYS = ["alpha", "bravo", "charlie", "delta"];
const citiesArb = fc.subarray(KEYS, { minLength: 1 }).chain((keys) => fc.tuple(...keys.map(citySpec)));

const workDir = mkdtempSync(join(tmpdir(), "cdk-ku7-"));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));
let runNo = 0;

function write(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function build(specs: readonly CitySpec[]): string {
  runNo += 1;
  const root = join(workDir, `run-${runNo}`);
  for (const spec of specs) {
    const dir = join(root, "cities", spec.key);
    mkdirSync(join(dir, "fixtures"), { recursive: true });
    mkdirSync(join(dir, "snapshots"), { recursive: true });
    write(join(dir, "city.json"), { ...(readNyc("city.json") as object), key: spec.key, apps: spec.apps });
    const entries = glossaryTemplate
      .map((e, i) => ({ ...e, reviewed: spec.reviewed[i] === true, reviewedBy: spec.reviewed[i] === true ? "Housing specialist" : "" }))
      .filter((e) => (spec.datasets as string[]).includes(e.datasetKey));
    write(join(dir, "glossary.json"), { city: spec.key, entries });
    for (const t of spec.datasets) {
      const mapping = { ...(readNyc(`${t}.mapping.json`) as object), city: spec.key } as Record<string, unknown>;
      if (spec.broken === t) mapping.firstYear = "not a year";
      write(join(dir, `${t}.mapping.json`), mapping);
      write(join(dir, "fixtures", `${t}.columns.json`), readNyc(`fixtures/${t}.columns.json`));
      // The sample rows play no part in the bundle; loadCity needs the file to hold a list of rows.
      write(join(dir, "fixtures", `${t}.sample.json`), []);
    }
    spec.snapshots.forEach((s, i) => write(join(dir, "snapshots", `${s.prefix}.${s.date}.json`), { city: spec.key, n: i }));
  }
  return root;
}

describe("KU7: the city bundle", () => {
  it("holds exactly the app's cities, mappings, reviewed entries and snapshots, or fails naming the city", { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(citiesArb, fc.constantFrom<AppKey>(...APPS), (specs, app) => {
        const root = build(specs);
        const listing = [...specs].filter((s) => s.apps.includes(app)).sort((a, b) => (a.key < b.key ? -1 : 1));
        const failing = listing.filter((s) => s.broken !== undefined || !s.datasets.some((t) => mappingApp(t) === app));
        if (failing.length > 0) {
          let message = "";
          expect(() => {
            try {
              loadAppBundles(app, root);
            } catch (error) {
              message = (error as Error).message;
              throw error;
            }
          }).toThrow();
          for (const s of failing) {
            expect(message).toContain(`cities/${s.key}:`);
            if (s.broken !== undefined) expect(message).toContain(`cities/${s.key}/${s.broken}.mapping.json`);
          }
          return;
        }
        const bundles = loadAppBundles(app, root);
        expect(bundles.map((b) => b.key)).toEqual(listing.map((s) => s.key));
        for (const [i, spec] of listing.entries()) {
          const bundle = bundles[i];
          if (bundle === undefined) throw new Error("missing bundle");
          const kept = spec.datasets.filter((t) => mappingApp(t) === app).sort();
          expect(bundle.mappings.map((m) => (m as { datasetKey: string; city: string }).datasetKey)).toEqual(kept);
          expect(bundle.mappings.every((m) => (m as { city: string }).city === spec.key)).toBe(true);
          const expectedEntries = glossaryTemplate.filter((e, j) => spec.reviewed[j] === true && (kept as string[]).includes(e.datasetKey));
          expect(bundle.glossary.map((e) => `${e.datasetKey}|${e.category}`)).toEqual(expectedEntries.map((e) => `${e.datasetKey}|${e.category}`));
          expect(bundle.glossary.every((e) => e.reviewed)).toBe(true);
          const expectedSnapshots = spec.snapshots
            .filter((s) => (kept as string[]).includes(s.prefix))
            .map((s) => `${s.prefix}.${s.date}.json`)
            .sort();
          expect(bundle.snapshots.map((s) => s.name)).toEqual(expectedSnapshots);
          for (const s of bundle.snapshots) expect((s.json as { city: string }).city).toBe(spec.key);
        }
      }),
      RUNS,
    );
  });
});
