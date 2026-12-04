/**
 * Requirement 12.4: `pnpm test:live` is a separate command, kept out of `pnpm verify`, with no skipped tests.
 * These checks read the commands, the Vitest configurations and the live test files. They make no request.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import rootConfig from "../../../vitest.config";
import adaptersConfig from "../vitest.config";
import liveConfig from "../vitest.live.config";

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");
const LIVE_DIR = join(import.meta.dirname, "..", "live");
const liveFiles = readdirSync(LIVE_DIR).filter((f) => f.endsWith(".ts"));

/** The `include` patterns of each inline project, and the config files the string entries name. */
function rootProjects(): { files: string[]; includes: string[] } {
  const files: string[] = [];
  const includes: string[] = [];
  for (const project of (rootConfig.test?.projects ?? []) as unknown[]) {
    if (typeof project === "string") files.push(project);
    else {
      const include = (project as { test?: { include?: unknown } }).test?.include;
      if (Array.isArray(include)) includes.push(...include.map(String));
    }
  }
  return { files, includes };
}

describe("the live smoke test (requirement 12.4)", () => {
  it("has its own command, and pnpm verify runs the default test run and the replayed end-to-end journeys (kit-ui C42), never the live tests", () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts["test:live"]).toBe("vitest --run --config skeleton/adapters/vitest.live.config.ts");
    expect(pkg.scripts.verify).toBe("pnpm typecheck && pnpm test --run && pnpm test:e2e");
    expect(pkg.scripts["test:e2e"]).toBe("tsx skeleton/ui/e2e/run.ts replay");
    expect(pkg.scripts.test).toBe("vitest");
  });

  it("is outside every project of the default test run", () => {
    const { files, includes } = rootProjects();
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((f) => f.endsWith("/vitest.config.ts"))).toBe(true);
    expect(includes.every((p) => p.endsWith(".test.ts"))).toBe(true);
    expect(adaptersConfig.test?.include).toEqual(["test/**/*.test.ts"]);
    expect(liveConfig.test?.include).toEqual(["live/**/*.live.ts"]);
    expect(liveFiles.length).toBeGreaterThan(0);
    expect(liveFiles.filter((f) => !f.endsWith(".live.ts"))).toEqual([]);
  });

  it("has no skipped test, and its configuration refuses .only", () => {
    for (const file of liveFiles) {
      expect(readFileSync(join(LIVE_DIR, file), "utf8"), file).not.toMatch(/\.(?:skip|todo|skipIf|runIf|only)\b|\bx(?:it|describe|test)\(/);
    }
    expect(liveConfig.test?.allowOnly).toBe(false);
  });
});
