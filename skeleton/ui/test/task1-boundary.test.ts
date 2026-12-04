/**
 * Boundary check (design-system task 1.2, changed by kit-ui C37 and C38).
 *
 * - No file in src/ imports a Node.js API, next/, `@civic-data-kit/adapters/node` or `@civic-data-kit/core/cities`,
 *   or uses process., require(, Buffer or __dirname. Everything under src/ runs in the browser.
 * - Files in src/components/ import nothing from `@civic-data-kit/adapters`. Only screens (src/screens/) may import
 *   its browser-safe main entry.
 * - server/ is the only place in the package that may import `@civic-data-kit/core/cities`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const packageDir = join(import.meta.dirname, "..");
const srcDir = join(packageDir, "src");

function listFiles(dir: string, pattern: RegExp): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "storybook-static") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, pattern));
    else if (pattern.test(name)) out.push(full);
  }
  return out;
}

interface Rule {
  pattern: RegExp;
  label: string;
}

const SRC_FORBIDDEN: Rule[] = [
  { pattern: /from\s+["']node:/, label: "Node.js built-in import" },
  { pattern: /from\s+["']next\//, label: "next/ import" },
  { pattern: /["']@civic-data-kit\/adapters\/node["']/, label: "@civic-data-kit/adapters/node import" },
  { pattern: /["']@civic-data-kit\/core\/cities["']/, label: "@civic-data-kit/core/cities import" },
  { pattern: /\bprocess\./, label: "process." },
  { pattern: /\brequire\(/, label: "require(" },
  { pattern: /\bBuffer\b/, label: "Buffer" },
  { pattern: /__dirname/, label: "__dirname" },
];

const COMPONENT_FORBIDDEN: Rule[] = [{ pattern: /["']@civic-data-kit\/adapters(\/[^"']*)?["']/, label: "@civic-data-kit/adapters import" }];

const CSS_FORBIDDEN: Rule[] = [
  { pattern: /fonts\.googleapis\.com/, label: "Google Fonts URL" },
  { pattern: /fonts\.gstatic\.com/, label: "gstatic fonts URL" },
];

const CORE_CITIES: Rule = { pattern: /["']@civic-data-kit\/core\/cities["']/, label: "@civic-data-kit/core/cities import" };

/** The rules a file under src/ must keep, by where it is. Exported for the test that proves the rules. */
export function rulesFor(relPath: string): Rule[] {
  if (relPath.endsWith(".css")) return CSS_FORBIDDEN;
  const parts = relPath.split(/[\\/]/);
  return parts[0] === "components" ? [...SRC_FORBIDDEN, ...COMPONENT_FORBIDDEN] : SRC_FORBIDDEN;
}

export function violations(relPath: string, source: string): string[] {
  return rulesFor(relPath)
    .filter(({ pattern }) => pattern.test(source))
    .map(({ label }) => label);
}

describe("src/ boundary: no Node.js, no next/, no Node-only kit entries, no adapters in components", () => {
  const files = listFiles(srcDir, /\.(ts|tsx|css)$/);
  it("finds at least one source file", () => {
    expect(files.length).toBeGreaterThan(0);
  });
  for (const file of files) {
    const rel = relative(srcDir, file);
    const source = readFileSync(file, "utf8");
    for (const { pattern, label } of rulesFor(rel)) {
      it(`${rel} does not use ${label}`, () => {
        expect(source, `${rel} must not contain ${label}`).not.toMatch(pattern);
      });
    }
  }
});

describe("the rules themselves", () => {
  it("refuse the adapters in a component and allow its main entry in a screen", () => {
    const main = 'import { createLiveDriver } from "@civic-data-kit/adapters";';
    expect(violations(join("components", "x.tsx"), main)).toContain("@civic-data-kit/adapters import");
    expect(violations(join("screens", "x.tsx"), main)).toEqual([]);
  });
  it("refuse the Node-only entries anywhere in src/", () => {
    expect(violations(join("screens", "x.tsx"), 'import { fileSnapshotStore } from "@civic-data-kit/adapters/node";')).toContain(
      "@civic-data-kit/adapters/node import",
    );
    expect(violations("x.ts", 'import { loadCity } from "@civic-data-kit/core/cities";')).toContain("@civic-data-kit/core/cities import");
  });
});

describe("server/ is the only place that imports @civic-data-kit/core/cities", () => {
  const outside = ["src", "test", "stories", "scripts", ".storybook", "e2e"].flatMap((d) => listFiles(join(packageDir, d), /\.(ts|tsx)$/));
  for (const file of outside) {
    const rel = relative(packageDir, file).split(sep).join("/");
    if (rel === "test/task1-boundary.test.ts") continue; // this file names the import in its rules
    it(`${rel} does not import @civic-data-kit/core/cities`, () => {
      expect(readFileSync(file, "utf8")).not.toMatch(CORE_CITIES.pattern);
    });
  }
});
