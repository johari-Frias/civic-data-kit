import { describe, expect, it } from "vitest";
import { findRepoRoot, listCityKeys, loadCity } from "../src/cities";
import { checkMapping } from "../src/conformance";

/** Runs the conformance suite on every mapping under cities/. `pnpm test:conformance` runs this file. */
const root = findRepoRoot(import.meta.dirname);
const now = new Date();
const format = (problems: Array<{ file?: string; path: string; message: string }>): string =>
  problems.map((p) => `  ${p.file ?? ""}${p.path === "" ? "" : ` ${p.path}`}: ${p.message}`).join("\n");

describe("conformance", () => {
  const keys = listCityKeys(root);

  it("finds at least one city", () => {
    expect(keys.length).toBeGreaterThan(0);
  });

  for (const key of keys) {
    describe(`city ${key}`, () => {
      const loaded = loadCity(root, key);

      it("loads", () => {
        if (!loaded.ok) expect.fail(`city ${key} could not be loaded:\n${format(loaded.problems)}`);
      });
      if (!loaded.ok) return;

      for (const dataset of loaded.value.datasets) {
        describe(`dataset ${dataset.datasetKey}`, () => {
          it("has its files", () => {
            if (dataset.problems.length > 0) expect.fail(format(dataset.problems));
          });
          const results = checkMapping({
            city: loaded.value.city,
            mappingJson: dataset.mappingJson,
            mappingFile: dataset.mappingFile,
            fileDatasetKey: dataset.datasetKey,
            columns: dataset.columns,
            sample: dataset.sample,
            glossary: loaded.value.glossary,
            now,
          });
          for (const result of results) {
            it(`check ${result.check}: ${result.name}`, () => {
              if (!result.passed) expect.fail(`${key}/${dataset.datasetKey} failed check ${result.check}:\n${format(result.problems)}`);
            });
          }
        });
      }
    });
  }
});
