import path from "node:path";
import { fileURLToPath } from "node:url";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import type { TestProjectInlineConfiguration } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * The four story projects: every story runs as a test in Chromium, once in each theme and language (design.md,
 * "Story projects"). Each project pins the `theme` and `locale` globals with the plugin's `initialGlobals` (V10).
 * The root vitest.config.ts lists them. axe runs in each story through the a11y addon, because
 * `.storybook/preview.tsx` sets `parameters.a11y.test` to "error".
 */
export const STORY_COMBINATIONS = [
  { theme: "light", locale: "en" },
  { theme: "dark", locale: "en" },
  { theme: "light", locale: "es" },
  { theme: "dark", locale: "es" },
] as const;

export const storyProjects: TestProjectInlineConfiguration[] = STORY_COMBINATIONS.map(({ theme, locale }) => ({
  extends: false,
  plugins: [storybookTest({ configDir: path.join(dirname, ".storybook"), initialGlobals: { theme, locale } })],
  test: {
    name: `ui-stories-${theme}-${locale}`,
    setupFiles: [path.join(dirname, "test", "stories-setup.ts")],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
}));
