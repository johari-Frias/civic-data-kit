/**
 * Playwright fixtures of the end-to-end journeys (kit-ui design.md "End-to-end tests"). Every journey imports `test`
 * and `expect` from here, never from `@playwright/test`, so that every request of every page goes through `portal`.
 *
 * Modes, chosen by the root command through `CDK_E2E_MODE`:
 *
 * - `replay` (`pnpm test:e2e`, in `pnpm verify`): requests to the page's origin continue; requests to a portal of the
 *   app's mappings are answered from the journey's recordings; any other request is aborted and fails the test with
 *   its URL (requirement 31.2). The clock is fixed to the journey's `recordedAt` (requirement 31.3).
 * - `record` (`pnpm test:e2e:record`): portal requests go to the real portal with `route.fetch()`, and each answer is
 *   reduced, checked and saved as the journey's recordings when the test passes (requirement 31.6).
 * - `live` (`pnpm test:e2e:live <url>`): the deployed app and the real portals, with no replay and no clock
 *   (requirement 31.5). Faults are still injected.
 *
 * In every mode a request that carries a token, or that goes anywhere but the page's origin and the app's portals,
 * fails the test (requirement 4.3). Faults (requirement 31.4): `fault: "hold"` holds every portal answer until
 * `portal.release()`; `fault: "abort"` fails every portal request, so the driver reads the bundled snapshots;
 * `portal.setOffline(true)` sets the context offline. Empty and incomplete states are journeys whose recordings hold
 * no rows or an error answer.
 */
import { join } from "node:path";
import { test as base, expect } from "@playwright/test";
import type { App } from "@civic-data-kit/core";
import { appMappings, createReplayer, JourneyRecorder, journeyName, mappingFor, portalOrigins, readJourney, replayResponse, tokenProblem } from "./portal";
import { expectAccessible } from "./screens";

export { expect } from "@playwright/test";

export type E2eMode = "replay" | "record" | "live";

/** The mode of this run. */
export function e2eMode(value = process.env.CDK_E2E_MODE): E2eMode {
  if (value === undefined || value === "" || value === "replay") return "replay";
  if (value === "record" || value === "live") return value;
  throw new Error(`CDK_E2E_MODE must be replay, record or live, not ${JSON.stringify(value)}`);
}

const MODE = e2eMode();

/** The repository root, from this file. */
const ROOT_PATH = join(import.meta.dirname, "..", "..", "..");

export type PortalFault = "none" | "hold" | "abort";

/** The options a project or a journey sets with `test.use`. */
export interface E2eOptions {
  /** The app under test. Each project sets it. */
  app: App;
  /** The journey's recordings folder name. Default: the spec file's name and the test title (`journeyName`). */
  journey: string | undefined;
  /** The fault injected into every portal request. */
  fault: PortalFault;
  /** In replay, the time the clock is fixed to when the journey has no recordings, such as a snapshot journey. */
  fixedTime: string | undefined;
}

export interface PortalControl {
  /** The journey's recordings folder name. */
  readonly journey: string;
  /** The time the clock is fixed to, in replay. */
  readonly fixedAt: string | undefined;
  /** Lets every held portal answer go (with `fault: "hold"`). */
  release(): void;
  /** Sets the browser context offline or back online. While offline, every portal request fails as disconnected. */
  setOffline(offline: boolean): Promise<void>;
  /** Every request URL the pages made, in order. */
  readonly requests: readonly string[];
}

export interface E2eFixtures {
  portal: PortalControl;
  /** Runs axe with the design-system tags on the page and fails on any violation. */
  axe: () => Promise<void>;
}

export const test = base.extend<E2eOptions & E2eFixtures>({
  app: ["lease-check", { option: true }],
  journey: [undefined, { option: true }],
  fault: ["none", { option: true }],
  fixedTime: [undefined, { option: true }],

  portal: [
    async ({ context, app, journey, fault, fixedTime, baseURL }, use, testInfo) => {
      if (baseURL === undefined) throw new Error("the project sets no baseURL");
      const pageOrigin = new URL(baseURL).origin;
      const mappings = appMappings(app, ROOT_PATH);
      const origins = portalOrigins(mappings);
      const name = journey ?? journeyName(testInfo.file, testInfo.title);
      const recorded = MODE === "replay" ? readJourney(ROOT_PATH, app, name) : { recordings: [] };
      const replayer = createReplayer(recorded.recordings);
      const recorder = MODE === "record" ? new JourneyRecorder(new Date().toISOString()) : undefined;
      const fixedAt = MODE === "replay" ? (recorded.recordedAt ?? fixedTime) : undefined;
      if (fixedAt !== undefined) await context.clock.setFixedTime(fixedAt);

      const failures: string[] = [];
      const requests: string[] = [];
      // While the context is offline, a portal request that still reaches this handler fails as the network would,
      // in every browser and mode, so the driver reads the bundled snapshots (kit-ui requirement 18.3).
      let offline = false;
      let release: () => void = () => undefined;
      const held = fault === "hold" ? new Promise<void>((done) => (release = done)) : Promise.resolve();
      context.on("request", (request) => requests.push(request.url()));

      await context.route(
        () => true,
        async (route, request) => {
          const url = new URL(request.url());
          if (url.origin === pageOrigin) return route.fallback();
          if (!origins.has(url.origin)) {
            failures.push(`a request went to ${url.href}, which is neither the page's origin nor a portal of the app's mappings`);
            return route.abort();
          }
          const token = tokenProblem(url, request.headers());
          if (token !== undefined) {
            failures.push(`a request was refused: ${token}`);
            return route.abort();
          }
          if (offline) return route.abort("internetdisconnected");
          if (fault === "abort") return route.abort();
          await held;
          if (MODE === "live") return route.fallback();
          const owner = mappingFor(url, mappings);
          if (!owner.ok) {
            failures.push(`a portal request was refused: ${owner.problem}`);
            return route.abort();
          }
          if (recorder !== undefined) {
            const response = await route.fetch();
            const fixture = recorder.add({ method: request.method(), url: request.url(), headers: request.headers() }, { status: response.status(), headers: response.headers(), text: await response.text() }, owner.mapping);
            if (fixture === undefined) return route.abort();
            const answer = replayResponse(fixture);
            return route.fulfill({ status: answer.status, headers: answer.headers, ...(answer.body === undefined ? {} : { body: answer.body }) });
          }
          const fixture = replayer.answer(request.method(), url);
          if (fixture === undefined) {
            failures.push(`no recording of the journey "${name}" matches ${request.method()} ${url.href}`);
            return route.abort();
          }
          const answer = replayResponse(fixture);
          return route.fulfill({ status: answer.status, headers: answer.headers, ...(answer.body === undefined ? {} : { body: answer.body }) });
        },
      );

      await use({ journey: name, fixedAt, release: () => release(), setOffline: async (value) => {
          offline = value;
          await context.setOffline(value);
        },
        requests,
      });

      release();
      await context.unrouteAll({ behavior: "ignoreErrors" });
      expect(failures, "requests outside the page's origin and the app's recorded portal answers").toEqual([]);
      if (recorder !== undefined) {
        expect(recorder.problems, "recordings refused").toEqual([]);
        if (testInfo.status === testInfo.expectedStatus) recorder.save(ROOT_PATH, app, name);
      }
    },
    { auto: true },
  ],

  // Every page is created after the portal routes are in place.
  page: async ({ page, portal }, use) => {
    void portal;
    await use(page);
  },

  axe: async ({ page }, use) => {
    await use(() => expectAccessible(page));
  },
});
