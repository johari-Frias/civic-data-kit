import { defineConfig } from "vitest/config";
import { storyProjects } from "./skeleton/ui/vitest.stories.config";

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
      // The design system's stories, run as tests in four theme and language combinations.
      ...storyProjects,
    ],
  },
});
