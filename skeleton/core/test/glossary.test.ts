import { describe, expect, it } from "vitest";
import { findRepoRoot, listCityKeys, loadCity } from "../src/cities";
import { checkGlossary } from "../src/conformance";
import { parseMapping } from "../src/mapping";
import { normaliseBatch } from "../src/normalise";

/** Glossary coverage (conformance check 8) for every city. `pnpm test:glossary` runs this file. */
const root = findRepoRoot(import.meta.dirname);

describe("glossary", () => {
  for (const key of listCityKeys(root)) {
    describe(`city ${key}`, () => {
      const loaded = loadCity(root, key);

      it("has a valid glossary.json", () => {
        if (!loaded.ok) expect.fail(loaded.problems.map((p) => `${p.file ?? ""} ${p.path}: ${p.message}`).join("\n"));
      });
      if (!loaded.ok) return;

      for (const dataset of loaded.value.datasets) {
        it(`covers every category in the ${dataset.datasetKey} sample`, () => {
          const mapping = parseMapping(dataset.mappingJson, dataset.mappingFile);
          if (!mapping.ok) expect.fail(`${dataset.mappingFile} is invalid; run pnpm test:conformance`);
          if (!mapping.ok) return;
          const { records } = normaliseBatch({
            mapping: mapping.value,
            timezone: loaded.value.city.timezone,
            rows: dataset.sample,
            loadedAt: "2000-01-01T00:00:00Z",
            now: new Date(),
          });
          const problems = checkGlossary(mapping.value, records, loaded.value.glossary);
          expect(problems.map((p) => p.message)).toEqual([]);
        });
      }
    });
  }
});
