/**
 * The root end-to-end commands (kit-ui C42):
 *
 *   pnpm test:e2e                        builds both apps with Turborepo, then runs every journey on the static
 *                                        builds with recorded portal answers and a fixed clock
 *   pnpm test:e2e:record                 builds both apps, then records the portal answers the journeys use from
 *                                        the real portals (Chromium at phone size, one worker). Run pnpm test:live first.
 *   pnpm test:e2e:live <url> [--app <app>]   runs the journeys against a deployed app and the real portals, without
 *                                        replay or clock, leaving out the tests tagged @replay
 *
 * In live mode the app is the one whose `siteUrl` has the URL's origin, or the one given with `--app`.
 */
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { App } from "@civic-data-kit/core";
import inspectionConfig from "../../../apps/inspection-finder/app.config";
import leaseConfig from "../../../apps/lease-check/app.config";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const UI = join(ROOT, "skeleton", "ui");
const APPS: readonly App[] = ["lease-check", "inspection-finder"];
const SITES: Record<App, string> = { "lease-check": leaseConfig.siteUrl, "inspection-finder": inspectionConfig.siteUrl };

export type Command =
  | { mode: "replay" }
  | { mode: "record" }
  | { mode: "live"; app: App; baseURL: string };

/** Reads the command's arguments. */
export function parseCommand(args: readonly string[]): { ok: true; command: Command } | { ok: false; problem: string } {
  const [mode, ...rest] = args;
  if ((mode === "replay" || mode === "record") && rest.length === 0) return { ok: true, command: { mode } };
  if (mode !== "live") return { ok: false, problem: "Usage: run.ts replay | record | live <url> [--app lease-check|inspection-finder]" };
  const usage = "Usage: pnpm test:e2e:live <url> [--app lease-check|inspection-finder]";
  const [address, flag, value, ...extra] = rest;
  if (address === undefined || extra.length > 0 || (flag !== undefined && (flag !== "--app" || value === undefined))) return { ok: false, problem: usage };
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return { ok: false, problem: `${usage}. The address must be a full https address.` };
  }
  if (url.protocol !== "https:") return { ok: false, problem: `${usage}. The address must be a full https address.` };
  let app: App | undefined;
  if (flag === "--app") {
    if (value !== "lease-check" && value !== "inspection-finder") return { ok: false, problem: `${usage}. The app must be lease-check or inspection-finder.` };
    app = value;
  } else app = APPS.find((a) => new URL(SITES[a]).origin === url.origin);
  if (app === undefined) return { ok: false, problem: `${url.origin} is not the address of either app. Add --app lease-check or --app inspection-finder.` };
  return { ok: true, command: { mode: "live", app, baseURL: url.origin } };
}

/** The steps a command runs: each a program, its arguments, its folder and its extra environment. */
export function steps(command: Command): Array<{ args: string[]; cwd: string; env: Record<string, string> }> {
  const build = { args: ["exec", "turbo", "run", "build", ...APPS.map((a) => `--filter=@civic-data-kit/${a}`)], cwd: ROOT, env: {} };
  const playwright = ["exec", "playwright", "test", "--config", "e2e/playwright.config.ts"];
  switch (command.mode) {
    case "replay":
      return [build, { args: playwright, cwd: UI, env: { CDK_E2E_MODE: "replay" } }];
    case "record":
      return [build, { args: [...playwright, ...APPS.flatMap((a) => ["--project", `${a}-chromium-phone`])], cwd: UI, env: { CDK_E2E_MODE: "record" } }];
    case "live":
      return [{ args: [...playwright, "--grep-invert", "@replay"], cwd: UI, env: { CDK_E2E_MODE: "live", CDK_E2E_APP: command.app, CDK_E2E_BASE_URL: command.baseURL } }];
  }
}

/**
 * How to start pnpm with `args` without a shell: the program pnpm names in `npm_execpath` when it runs a package
 * script, either its executable or its script run with Node. Without it, `pnpm` is started from the path.
 */
function pnpm(args: string[]): [string, string[]] {
  const program = process.env.npm_execpath;
  if (program === undefined || program === "") return ["pnpm", args];
  return /\.c?js$/.test(program) ? [process.execPath, [program, ...args]] : [program, args];
}

function main(args: readonly string[]): number {
  const parsed = parseCommand(args);
  if (!parsed.ok) {
    console.error(parsed.problem);
    return 1;
  }
  if (parsed.command.mode === "record") console.log("Recording from the real portals. Run pnpm test:live first, as tech.md asks before recording.");
  for (const step of steps(parsed.command)) {
    const result = spawnSync(...pnpm(step.args), { cwd: step.cwd, env: { ...process.env, ...step.env }, stdio: "inherit" });
    if (result.error !== undefined) {
      console.error(`pnpm could not be started: ${result.error.message}`);
      return 1;
    }
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

const invoked = process.argv[1];
const same = (a: string, b: string): boolean => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (invoked !== undefined && same(resolve(invoked), fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
