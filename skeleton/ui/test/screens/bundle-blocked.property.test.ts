/**
 * Lease-check task 16.2 and inspection-finder task 18.2 (privacy-reviewer finding, docs/reports/accessibility.md
 * "Agent reviews"), with portal-adapters property 11: for any snapshot file, no blocked field survives into the city
 * bundle that `loadAppBundles` passes to the pages. Blocked columns are removed from every row, from `columns` and
 * from `types`, whatever their case; every other key and value is kept unchanged.
 */
import fc from "fast-check";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadAppBundles, withoutBlockedFields } from "../../server";

const RUNS = { numRuns: 200 } as const;

const column = fc.stringMatching(/^[a-z][a-z0-9_]{0,11}$/);
/** The same name with each letter's case chosen at random, as a portal may send it. */
const anyCase = (name: string): fc.Arbitrary<string> =>
  fc.array(fc.boolean(), { minLength: name.length, maxLength: name.length }).map((upper) => [...name].map((ch, i) => (upper[i] === true ? ch.toUpperCase() : ch)).join(""));

const input = fc
  .record({
    blocked: fc.uniqueArray(column, { minLength: 1, maxLength: 5 }),
    other: fc.uniqueArray(column, { maxLength: 6 }),
  })
  .map(({ blocked, other }) => ({ blocked, other: other.filter((c) => !blocked.includes(c)) }))
  .chain(({ blocked, other }) =>
    fc.record({
      blocked: fc.constant(blocked),
      other: fc.constant(other),
      blockedAs: fc.tuple(...blocked.map(anyCase)),
      rows: fc.array(fc.tuple(fc.subarray(blocked.map((_, i) => i)), fc.subarray(other), fc.oneof(fc.string(), fc.constant(null))), { maxLength: 8 }),
    }),
  );

describe("bundle: no blocked field survives into a page's snapshots", () => {
  it("removes every blocked column from rows, columns and types and keeps everything else", () => {
    fc.assert(
      fc.property(input, ({ blocked, other, blockedAs, rows }) => {
        const all = [...other, ...blockedAs].sort();
        const json = {
          snapshotVersion: 1,
          city: "nyc",
          columns: all,
          types: Object.fromEntries(all.map((c) => [c, "text"])),
          rows: rows.map(([blockedIdx, kept, value]) => Object.fromEntries([...kept.map((c) => [c, value]), ...blockedIdx.map((i) => [blockedAs[i] as string, "x"])])),
        };
        const out = withoutBlockedFields(json, blocked) as typeof json;
        const isBlocked = (key: string): boolean => blocked.includes(key.toLowerCase());
        expect(out.columns.some(isBlocked)).toBe(false);
        expect(Object.keys(out.types).some(isBlocked)).toBe(false);
        for (const row of out.rows) expect(Object.keys(row).some(isBlocked)).toBe(false);
        expect(out.columns).toEqual(json.columns.filter((c) => !isBlocked(c)));
        out.rows.forEach((row, i) => expect(row).toEqual(Object.fromEntries(Object.entries(json.rows[i] as object).filter(([k]) => !isBlocked(k)))));
        expect(out.snapshotVersion).toBe(1);
        expect(out.city).toBe("nyc");
      }),
      RUNS,
    );
  });

  it("leaves a value that is not an object unchanged, so the driver still refuses it", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.array(fc.string())), (value) => {
        expect(withoutBlockedFields(value, ["owner"])).toEqual(value);
      }),
      RUNS,
    );
  });

  describe("loadAppBundles", () => {
    const nycDir = join(import.meta.dirname, "..", "..", "..", "..", "cities", "nyc");
    const root = mkdtempSync(join(tmpdir(), "cdk-bundle-blocked-"));
    afterAll(() => rmSync(root, { recursive: true, force: true }));

    it("bundles a snapshot that holds a blocked column without that column", () => {
      const dataset = "housing-violations";
      const mapping = JSON.parse(readFileSync(join(nycDir, `${dataset}.mapping.json`), "utf8")) as { blockedFields: string[]; app: "lease-check" };
      const blockedColumn = mapping.blockedFields[0];
      if (blockedColumn === undefined) throw new Error(`${dataset} has no blocked field`);
      const dir = join(root, "cities", "nyc");
      mkdirSync(join(dir, "fixtures"), { recursive: true });
      mkdirSync(join(dir, "snapshots"), { recursive: true });
      const copy = (name: string): void => writeFileSync(join(dir, name), readFileSync(join(nycDir, name)));
      writeFileSync(join(dir, "city.json"), `${JSON.stringify({ ...(JSON.parse(readFileSync(join(nycDir, "city.json"), "utf8")) as object), apps: [mapping.app] })}\n`);
      writeFileSync(join(dir, "glossary.json"), `${JSON.stringify({ city: "nyc", entries: [] })}\n`);
      copy(`${dataset}.mapping.json`);
      copy(`fixtures/${dataset}.columns.json`);
      writeFileSync(join(dir, "fixtures", `${dataset}.sample.json`), "[]\n");
      const columns = ["bin", blockedColumn].sort();
      writeFileSync(
        join(dir, "snapshots", `${dataset}.2026-11-26.json`),
        `${JSON.stringify({ city: "nyc", columns, types: Object.fromEntries(columns.map((c) => [c, "text"])), rows: [{ bin: "1", [blockedColumn]: "blocked value" }] })}\n`,
      );
      const [bundle] = loadAppBundles(mapping.app, root);
      const snapshot = bundle?.snapshots[0]?.json as { columns: string[]; types: object; rows: object[] };
      expect(snapshot.columns).toEqual(["bin"]);
      expect(Object.keys(snapshot.types)).toEqual(["bin"]);
      expect(snapshot.rows).toEqual([{ bin: "1" }]);
      expect(JSON.stringify(bundle)).not.toContain("blocked value");
    });
  });
});
