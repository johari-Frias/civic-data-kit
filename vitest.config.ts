import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "skeleton/*/vitest.config.ts",
      "services/*/vitest.config.ts",
      {
        test: {
          name: "scripts",
          include: ["scripts/**/*.test.ts"],
        },
      },
    ],
  },
});
