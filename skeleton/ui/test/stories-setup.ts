/**
 * Runs after every story test, in the four story projects (design.md "Story projects"):
 *   DS2, token colours only; and requirement 6.7, no English catalogue text on a Spanish page.
 * The server-rendering and hydration check is added by task 19.6, because it needs each story's component.
 */
import { afterEach } from "vitest";
import { readTokens } from "../scripts/contrast-core";
import tokensCss from "../src/styles/tokens.css?raw";
import { checkSpanishText, checkTokenColours, overlayRoots, storyRoot } from "./story-checks";

afterEach(() => {
  const root = storyRoot(document);
  if (root === undefined) return;
  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const tokenHexes = new Set(Object.values(readTokens(tokensCss, theme)));

  const problems = checkTokenColours(root, tokenHexes).map((p) => `DS2: ${p}`);
  if (document.documentElement.lang === "es") problems.push(...checkSpanishText(root).map((p) => `Spanish: ${p}`));
  // popovers that React Aria portals to the body, such as an open suggestion list or city list (task 10)
  for (const overlay of overlayRoots(document)) {
    problems.push(...checkTokenColours(overlay, tokenHexes, true).map((p) => `DS2 (overlay): ${p}`));
    if (document.documentElement.lang === "es") problems.push(...checkSpanishText(overlay, true).map((p) => `Spanish (overlay): ${p}`));
  }
  if (problems.length > 0) throw new Error(`${problems.length} story check problem(s):\n${[...new Set(problems)].slice(0, 20).join("\n")}`);
});
