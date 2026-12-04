/**
 * kit-ui task 1.3 (requirement 24.1): no user-facing string is written directly in a screen, a report part or an
 * app's route. Every one comes from the `skeleton/ui` catalogues or from the app's own wording. The scan is the
 * design-system one (`scripts/hardcoded-strings.ts`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { findHardcodedStrings } from "../../scripts/hardcoded-strings";

const uiDir = join(import.meta.dirname, "..", "..");
const repoDir = join(uiDir, "..", "..");
const screensDir = join(uiDir, "src", "screens");
const appsDir = join(repoDir, "apps");

function listTsx(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === "out") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listTsx(full));
    else if (name.endsWith(".tsx") && !name.endsWith(".stories.tsx")) out.push(full);
  }
  return out;
}

/** The route files of every app: `apps/<app>/app/**\/*.tsx`. */
function routeFiles(): string[] {
  if (!existsSync(appsDir)) return [];
  return readdirSync(appsDir).flatMap((app) => listTsx(join(appsDir, app, "app")));
}

describe("no hard-coded user-facing strings in screens and routes", () => {
  const files = [...listTsx(screensDir), ...routeFiles()];
  it("scans src/screens", () => {
    expect(existsSync(screensDir)).toBe(true);
  });
  for (const file of files) {
    const rel = relative(repoDir, file).split(sep).join("/");
    it(`${rel} holds no hard-coded string`, () => {
      expect(findHardcodedStrings(readFileSync(file, "utf8"))).toEqual([]);
    });
  }
});
