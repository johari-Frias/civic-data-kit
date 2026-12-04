/** kit-ui task 3.1: the city bundles of the real `cities/nyc` (requirements 3.1 to 3.4, 3.6). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadAppBundles, type CityBundle } from "../../server";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const nycDir = join(repoRoot, "cities", "nyc");

function nyc(bundles: CityBundle[]): CityBundle {
  const found = bundles.find((b) => b.key === "nyc");
  if (found === undefined) throw new Error("no nyc bundle");
  return found;
}

const datasetKeys = (bundle: CityBundle): string[] => bundle.mappings.map((m) => (m as { datasetKey: string }).datasetKey);

describe("loadAppBundles on the real cities/ folder", () => {
  it("gives Lease Check the two New York housing mappings, in datasetKey order", () => {
    expect(datasetKeys(nyc(loadAppBundles("lease-check", repoRoot)))).toEqual(["housing-complaints", "housing-violations"]);
  });

  it("gives Inspection Finder the restaurant mapping only", () => {
    expect(datasetKeys(nyc(loadAppBundles("inspection-finder", repoRoot)))).toEqual(["restaurant-inspections"]);
  });

  it("passes the mapping files and city.json as they are on disk", () => {
    const bundle = nyc(loadAppBundles("inspection-finder", repoRoot));
    expect(bundle.mappings[0]).toEqual(JSON.parse(readFileSync(join(nycDir, "restaurant-inspections.mapping.json"), "utf8")));
    expect(bundle.city).toEqual(JSON.parse(readFileSync(join(nycDir, "city.json"), "utf8")));
  });

  it("passes no glossary entry that is not reviewed", () => {
    const glossary = JSON.parse(readFileSync(join(nycDir, "glossary.json"), "utf8")) as { entries: Array<{ reviewed: boolean; datasetKey: string }> };
    for (const app of ["lease-check", "inspection-finder"] as const) {
      const bundle = nyc(loadAppBundles(app, repoRoot));
      const keys = new Set(datasetKeys(bundle));
      expect(bundle.glossary.every((e) => e.reviewed)).toBe(true);
      expect(bundle.glossary).toEqual(glossary.entries.filter((e) => e.reviewed && keys.has(e.datasetKey)));
    }
  });

  it("passes the snapshot files of the app's datasets only, with their content", () => {
    const files = readdirSync(join(nycDir, "snapshots")).sort();
    const lease = nyc(loadAppBundles("lease-check", repoRoot));
    expect(lease.snapshots.map((s) => s.name)).toEqual(files.filter((f) => f.startsWith("housing-")));
    const inspection = nyc(loadAppBundles("inspection-finder", repoRoot));
    expect(inspection.snapshots.map((s) => s.name)).toEqual(files.filter((f) => f.startsWith("restaurant-inspections.")));
    for (const s of [...lease.snapshots, ...inspection.snapshots]) {
      expect(s.json).toEqual(JSON.parse(readFileSync(join(nycDir, "snapshots", s.name), "utf8")));
    }
  });

  it("returns plain JSON, so a route can pass it to a client component", () => {
    const bundles = loadAppBundles("lease-check", repoRoot);
    expect(JSON.parse(JSON.stringify(bundles))).toEqual(bundles);
  });

  it("finds the repository root from the working folder when no root is given", () => {
    expect(datasetKeys(nyc(loadAppBundles("lease-check")))).toEqual(["housing-complaints", "housing-violations"]);
  });
});
