/**
 * Node-only part of the contrast pairs: reads tokens.css from disk. Everything else is in contrast-core.ts.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readTokens } from "./contrast-core";

export * from "./contrast-core";

export function readTokensFile(root: string): { light: ReturnType<typeof readTokens>; dark: ReturnType<typeof readTokens> } {
  const css = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
  return { light: readTokens(css, "light"), dark: readTokens(css, "dark") };
}