import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The live smoke test, run only by `pnpm test:live` (design.md, "Testing strategy"). The root vitest.config.ts lists
 * only each package's `vitest.config.ts`, so `pnpm verify` never runs `live/`.
 *
 * - `root` is this folder, because the command runs from the repository root and Vitest's root defaults to the
 *   working directory.
 * - Files run one at a time, so requests to the portals never overlap.
 * - The batch retry policy waits up to 120 seconds per attempt over six attempts, so a test may take minutes when a
 *   portal is slow. A portal that is down still fails the test once the retries are used up.
 * - `.only` is refused, so that no test is ever skipped.
 */
export default defineConfig({
  test: {
    name: "adapters-live",
    root: fileURLToPath(new URL(".", import.meta.url)),
    include: ["live/**/*.live.ts"],
    fileParallelism: false,
    testTimeout: 900_000,
    hookTimeout: 900_000,
    allowOnly: false,
  },
});
