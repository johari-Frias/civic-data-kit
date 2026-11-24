import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = join(import.meta.dirname, "..", "src");
const browserFiles = readdirSync(srcDir).filter((f) => f.endsWith(".ts") && f !== "cities.ts");

describe("the main entry point is browser-safe", () => {
  it("imports nothing from cities.ts", () => {
    for (const file of browserFiles) expect(readFileSync(join(srcDir, file), "utf8")).not.toMatch(/from\s+"\.\/cities"/);
  });

  it("uses no Node.js API", () => {
    for (const file of browserFiles) {
      const source = readFileSync(join(srcDir, file), "utf8");
      expect(source, file).not.toMatch(/from\s+"node:|require\(|\bprocess\.|\bBuffer\b|__dirname/);
    }
  });
});
