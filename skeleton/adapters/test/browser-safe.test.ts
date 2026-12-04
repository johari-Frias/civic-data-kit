import { readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(import.meta.dirname, "..", "src");
const browserFiles = readdirSync(srcDir).filter((f) => f.endsWith(".ts") && f !== "node.ts");
const importedModules = (source: string): string[] =>
  [...source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)"([^"]+)"/g)].map((m) => m[1] as string);

describe("the main entry point is browser-safe", () => {
  it("has files to check", () => {
    expect(browserFiles).toContain("index.ts");
  });

  it("uses no Node.js API outside node.ts", () => {
    for (const file of browserFiles) {
      const source = readFileSync(join(srcDir, file), "utf8");
      expect(source, file).not.toMatch(/from\s+"node:|import\s*\(\s*"node:|require\(|\bprocess\.|\bBuffer\b|__dirname/);
    }
  });

  it("imports no Node.js built-in module by its bare name outside node.ts", () => {
    const builtins = new Set(builtinModules);
    for (const file of browserFiles) {
      const source = readFileSync(join(srcDir, file), "utf8");
      for (const name of importedModules(source)) expect(builtins.has(name), `${file} imports "${name}"`).toBe(false);
    }
  });

  it("exports from the Node entry exactly the snapshot file store, the snapshot file writer and the city loader (requirement 1.5)", async () => {
    expect(Object.keys(await import("../src/node")).sort()).toEqual(["fileSnapshotStore", "loadLiveCity", "writeSnapshotFile"]);
  }, 60_000);
  it("exports the live driver, the memory snapshot store and the snapshot functions from the main entry point", async () => {
    const main = await import("../src/index");
    for (const name of ["createLiveDriver", "parseLiveCity", "memorySnapshotStore", "newestSnapshot", "buildSnapshot", "serialiseSnapshot", "snapshotFileName", "snapshotRows", "snapshotCovers", "searchSnapshot", "SnapshotSchema", "SNAPSHOT_MAX_BYTES", "SearchInputSchema", "ReadPlaceInputSchema"]) {
      expect(Object.hasOwn(main, name), name).toBe(true);
    }
    for (const name of ["fileSnapshotStore", "writeSnapshotFile", "loadLiveCity"]) expect(Object.hasOwn(main, name), name).toBe(false);
  });
  it("never imports node.ts from the browser-safe files, so index.ts exports nothing from it", () => {
    for (const file of browserFiles) {
      const source = readFileSync(join(srcDir, file), "utf8");
      expect(importedModules(source), file).not.toContain("./node");
    }
  });
});
