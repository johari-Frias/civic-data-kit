/**
 * Task 1.2: boundary check.
 * No file in src/ may import Node.js APIs, next/, @civic-data-kit/adapters,
 * or use process., require(, Buffer or __dirname.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(import.meta.dirname, "..", "src");

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

const TS_FORBIDDEN = [
  { pattern: /from\s+["']node:/, label: "Node.js built-in import" },
  { pattern: /from\s+["']next\//, label: "next/ import" },
  { pattern: /from\s+["']@civic-data-kit\/adapters/, label: "@civic-data-kit/adapters import" },
  { pattern: /\bprocess\./, label: "process." },
  { pattern: /\brequire\(/, label: "require(" },
  { pattern: /\bBuffer\b/, label: "Buffer" },
  { pattern: /__dirname/, label: "__dirname" },
];

const CSS_FORBIDDEN = [
  { pattern: /fonts\.googleapis\.com/, label: "Google Fonts URL" },
  { pattern: /fonts\.gstatic\.com/, label: "gstatic fonts URL" },
];

describe("src/ boundary: no Node.js, no next/, no adapters, no forbidden globals", () => {
  const files = listFiles(srcDir);

  it("finds at least one source file", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    const rel = relative(srcDir, file);
    const source = readFileSync(file, "utf8");
    const isCss = file.endsWith(".css");
    const forbidden = isCss ? CSS_FORBIDDEN : TS_FORBIDDEN;

    for (const { pattern, label } of forbidden) {
      it(`${rel} does not use ${label}`, () => {
        expect(source, `${rel} must not contain ${label}`).not.toMatch(pattern);
      });
    }
  }
});
