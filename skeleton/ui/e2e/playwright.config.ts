/**
 * The end-to-end tests of both apps (kit-ui design.md "End-to-end tests"). Run through the root commands, which set
 * `CDK_E2E_MODE`: `pnpm test:e2e` (replay), `pnpm test:e2e:record` and `pnpm test:e2e:live <url>`.
 *
 * Projects, per app: Chromium, Firefox and WebKit at 390 by 844 and 1280 by 800 (build-spec 16.1), each running the
 * app's journeys in `<app>/` and the harness checks in `harness/`; and one `<app>-look` project in Chromium at
 * 390 by 844 and device scale factor 2 for the screenshots and measurements of `look/` (requirement 30.2).
 * Locally, two `webServer` entries serve each app's static build with `serve-out.ts`. In live mode the base URL is the
 * deployed app and there is no server.
 */
import { defineConfig, type PlaywrightTestProject } from "@playwright/test";
import type { App } from "@civic-data-kit/core";
import { e2eMode, type E2eOptions } from "./fixtures";

const mode = e2eMode();

/** The local ports of design.md "Serving". */
export const PORTS: Record<App, number> = { "lease-check": 4310, "inspection-finder": 4320 };

const APPS: readonly App[] = ["lease-check", "inspection-finder"];
const BROWSERS = ["chromium", "firefox", "webkit"] as const;
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } } as const;

function liveTarget(): { app: App; baseURL: string } {
  const app = process.env.CDK_E2E_APP;
  const baseURL = process.env.CDK_E2E_BASE_URL;
  if ((app !== "lease-check" && app !== "inspection-finder") || baseURL === undefined) throw new Error("live mode needs CDK_E2E_APP and CDK_E2E_BASE_URL; run it with pnpm test:e2e:live <url>");
  return { app, baseURL };
}

const targets: Array<{ app: App; baseURL: string }> = mode === "live" ? [liveTarget()] : APPS.map((app) => ({ app, baseURL: `http://127.0.0.1:${PORTS[app]}` }));

const projects: Array<PlaywrightTestProject<E2eOptions>> = targets.flatMap(({ app, baseURL }) => [
  ...BROWSERS.flatMap((browserName) =>
    (Object.keys(SIZES) as Array<keyof typeof SIZES>).map((size) => ({
      name: `${app}-${browserName}-${size}`,
      testMatch: [`${app}/**/*.spec.ts`, "harness/**/*.spec.ts"],
      use: { app, baseURL, browserName, viewport: SIZES[size] },
    })),
  ),
  {
    name: `${app}-look`,
    testMatch: ["look/**/*.spec.ts"],
    use: { app, baseURL, browserName: "chromium" as const, viewport: SIZES.phone, deviceScaleFactor: 2 },
  },
]);

export default defineConfig<E2eOptions>({
  testDir: ".",
  outputDir: "test-results",
  forbidOnly: true,
  retries: 0,
  // Recording writes each journey's folder; one worker keeps the portals' load low.
  ...(mode === "record" ? { workers: 1 } : {}),
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects,
  ...(mode === "live"
    ? {}
    : {
        webServer: APPS.map((app) => ({
          name: app,
          command: `pnpm exec tsx skeleton/ui/e2e/serve-out.ts apps/${app}/out --port ${PORTS[app]}`,
          cwd: "../../..",
          url: `http://127.0.0.1:${PORTS[app]}/`,
          reuseExistingServer: false,
          timeout: 60_000,
        })),
      }),
});
