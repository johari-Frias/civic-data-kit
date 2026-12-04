import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";

/**
 * Storybook for the design system. Telemetry is off (V14); the environment variable that stops the boot event is set by
 * scripts/storybook.ts. The framework's default `reactDocgen` stays, because TypeScript 7 has no compiler API (V13).
 */
const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.stories.tsx", "../stories/**/*.stories.tsx", "../design-review/**/*.stories.tsx", "../test/visual/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  core: { disableTelemetry: true },
  staticDirs: ["./static"],
  viteFinal: async (viteConfig) => {
    viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwindcss()];
    return viteConfig;
  },
};

export default config;
