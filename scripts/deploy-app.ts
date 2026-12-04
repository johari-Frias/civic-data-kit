/**
 * `pnpm deploy:app <lease-check | inspection-finder>` (lease-check design.md "Deployment", docs/decisions/014).
 *
 * 1. Checks the argument and takes the Amplify app ID from the table below (branch `main`). The region comes from the
 *    AWS CLI's own configuration; the script names none.
 * 2. Builds the app (`pnpm --filter @civic-data-kit/<app> build`) and checks that `out/index.html` exists.
 * 3. Zips the contents of `out/` with fflate, paths relative to `out/` with forward slashes, into the temporary folder.
 * 4. `aws amplify create-deployment --app-id <id> --branch-name main` gives `jobId` and `zipUploadUrl`.
 * 5. Uploads the zip to `zipUploadUrl` with an HTTP PUT.
 * 6. `aws amplify start-deployment --app-id <id> --branch-name main --job-id <jobId>`, then
 *    `aws amplify get-job --app-id <id> --branch-name main --job-id <jobId>` until the job's status is `SUCCEED`,
 *    `FAILED` or `CANCELLED` (AWS CLI reference, get-job: CREATED, PENDING, PROVISIONING, RUNNING, FAILED, SUCCEED,
 *    CANCELLING, CANCELLED).
 * 7. Checks the public address: every page the build wrote (each `index.html`) answers 200 with HTML, and every
 *    stylesheet and font the home page uses answers 200 from the same origin.
 * 8. Prints the job ID, the result and the public address.
 *
 * Every AWS CLI call selects only the fields it needs with `--query`, so no ARN and no account identifier is read
 * from its output. Nothing printed holds a key, a token, the upload URL or an account identifier: error text from the
 * CLI is printed only after those are removed. Any failure stops the script with the step's name and exit code 1; a
 * failed or stopped job leaves the previous deployment live.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync, type Zippable } from "fflate";

/** The two Amplify apps of docs/decisions/014. The IDs are part of the public addresses and are not secret. */
export const AMPLIFY_APPS = {
  "lease-check": { appId: "d1fslx9m5womam", url: "https://main.d1fslx9m5womam.amplifyapp.com" },
  "inspection-finder": { appId: "d2hc4syzeeboag", url: "https://main.d2hc4syzeeboag.amplifyapp.com" },
} as const;
export type AppKey = keyof typeof AMPLIFY_APPS;
export const BRANCH = "main";

/** Job statuses after which the job does not change (AWS CLI reference, get-job). */
export const FINAL_STATUSES = ["SUCCEED", "FAILED", "CANCELLED"] as const;
export const JOB_STATUSES = ["CREATED", "PENDING", "PROVISIONING", "RUNNING", "FAILED", "SUCCEED", "CANCELLING", "CANCELLED"] as const;

export class StepError extends Error {
  constructor(
    readonly step: string,
    message: string,
  ) {
    super(message);
    this.name = "StepError";
  }
}

/** The app key of the command line, or a `StepError` naming the two keys. */
export function parseAppArgument(argv: readonly string[]): AppKey {
  const args = argv.filter((a) => a !== "--");
  const [app, ...rest] = args;
  if (app === undefined || rest.length > 0 || !Object.hasOwn(AMPLIFY_APPS, app)) {
    throw new StepError("argument", `Give exactly one app: ${Object.keys(AMPLIFY_APPS).join(" or ")}. Usage: pnpm deploy:app <app>`);
  }
  return app as AppKey;
}

/** Every file under `dir`, as paths relative to it with forward slashes, sorted. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const name of readdirSync(current)) {
      const full = join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

/** The zip of the contents of `outDir`: entries relative to it with forward slashes, so `index.html` is at the root. */
export function zipOut(outDir: string): Uint8Array {
  const files: Zippable = {};
  for (const path of listFiles(outDir)) files[path] = new Uint8Array(readFileSync(join(outDir, ...path.split("/"))));
  return zipSync(files, { level: 9 });
}

/** The address of each page the build wrote: `index.html` → `/`, `report/index.html` → `/report/`. */
export function pagePaths(files: readonly string[]): string[] {
  return files.filter((f) => f === "index.html" || f.endsWith("/index.html")).map((f) => `/${f.slice(0, -"index.html".length)}`);
}

/** Removes from CLI text anything that could identify the account or grant access: 12-digit numbers, ARNs, URLs with a query. */
export function scrub(text: string, secrets: readonly string[] = []): string {
  let out = text;
  for (const s of secrets) if (s !== "") out = out.split(s).join("[removed]");
  return out
    .replace(/arn:aws[a-z-]*:[^\s"']*/g, "[arn removed]")
    .replace(/\b\d{12}\b/g, "[number removed]")
    .replace(/https?:\/\/[^\s"']*\?[^\s"']*/g, "[url removed]");
}

export interface CommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export interface DeployDeps {
  /** Runs a program with arguments and returns its exit status and output. */
  run(command: string, args: readonly string[]): CommandResult;
  fetch(url: string, init?: { method?: string; body?: Uint8Array; headers?: Record<string, string> }): Promise<{ status: number; headers: { get(name: string): string | null }; text(): Promise<string> }>;
  /** Writes one line of output. */
  log(line: string): void;
  sleep(ms: number): Promise<void>;
  /** The repository root. */
  root: string;
  /** How often the job status is read, and for how long at most. */
  pollMs?: number;
  timeoutMs?: number;
}

export interface DeployResult {
  jobId: string;
  status: string;
  url: string;
  checks: Array<{ url: string; status: number }>;
}

/** Runs an AWS CLI command and returns its standard output, or throws a `StepError` with scrubbed error text. */
function aws(deps: DeployDeps, step: string, args: readonly string[], secrets: readonly string[] = []): string {
  const result = deps.run("aws", [...args, "--no-cli-pager"]);
  if (result.status !== 0) throw new StepError(step, `aws exited with ${String(result.status)}: ${scrub(result.stderr.trim(), secrets) || "(no message)"}`);
  return result.stdout.trim();
}

/** The stylesheets of a page, and the fonts those stylesheets use, as same-origin paths. */
export function assetPaths(html: string, css: (path: string) => Promise<string>): Promise<{ styles: string[]; fonts: string[] }> {
  const styles = [...new Set([...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g), ...html.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*rel="stylesheet"/g)].map((m) => m[1] as string))];
  return (async () => {
    const fonts = new Set<string>();
    for (const style of styles) {
      // A font address in a stylesheet is relative to the stylesheet; it is kept as a path on the same site.
      const base = new URL(style, "https://site.invalid/");
      for (const m of (await css(style)).matchAll(/url\(\s*["']?([^"')]+\.(?:woff2|woff|ttf|otf))["']?\s*\)/g)) {
        const font = new URL(m[1] as string, base);
        fonts.add(font.origin === base.origin ? font.pathname : font.toString());
      }
    }
    return { styles, fonts: [...fonts].sort() };
  })();
}

export async function deploy(app: AppKey, deps: DeployDeps): Promise<DeployResult> {
  const { appId, url } = AMPLIFY_APPS[app];
  const outDir = join(deps.root, "apps", app, "out");

  deps.log(`Building ${app}.`);
  const build = deps.run("pnpm", ["--filter", `@civic-data-kit/${app}`, "build"]);
  if (build.status !== 0) throw new StepError("build", `the build exited with ${String(build.status)}. Run "pnpm --filter @civic-data-kit/${app} build" to see why.`);
  if (!existsSync(join(outDir, "index.html"))) throw new StepError("build", `apps/${app}/out/index.html is missing.`);
  const files = listFiles(outDir);
  const pages = pagePaths(files);

  const zip = zipOut(outDir);
  const work = mkdtempSync(join(tmpdir(), `cdk-deploy-${app}-`));
  const zipPath = join(work, `${app}.zip`);
  writeFileSync(zipPath, zip);
  deps.log(`Zipped ${files.length} files (${zip.byteLength} bytes): ${pages.join(", ")}.`);

  try {
    const created = aws(deps, "create-deployment", ["amplify", "create-deployment", "--app-id", appId, "--branch-name", BRANCH, "--query", "{jobId: jobId, zipUploadUrl: zipUploadUrl}", "--output", "json"]);
    let parsed: { jobId?: unknown; zipUploadUrl?: unknown };
    try {
      parsed = JSON.parse(created) as typeof parsed;
    } catch {
      throw new StepError("create-deployment", "the AWS CLI did not answer with JSON.");
    }
    const jobId = typeof parsed.jobId === "string" && /^[0-9]+$/.test(parsed.jobId) ? parsed.jobId : undefined;
    const uploadUrl = typeof parsed.zipUploadUrl === "string" && parsed.zipUploadUrl.startsWith("https://") ? parsed.zipUploadUrl : undefined;
    if (jobId === undefined || uploadUrl === undefined) throw new StepError("create-deployment", "the answer has no job ID or no https upload address.");
    deps.log(`Created deployment job ${jobId}.`);

    const put = await deps.fetch(uploadUrl, { method: "PUT", body: zip, headers: { "Content-Type": "application/zip" } });
    if (put.status < 200 || put.status >= 300) throw new StepError("upload", `the upload answered HTTP ${put.status}.`);
    deps.log("Uploaded the zip.");

    const started = aws(deps, "start-deployment", ["amplify", "start-deployment", "--app-id", appId, "--branch-name", BRANCH, "--job-id", jobId, "--query", "jobSummary.status", "--output", "text"], [uploadUrl]);
    deps.log(`Started job ${jobId}: ${scrub(started, [uploadUrl])}.`);

    const poll = deps.pollMs ?? 5_000;
    const deadline = Date.now() + (deps.timeoutMs ?? 20 * 60_000);
    let status = started;
    while (!(FINAL_STATUSES as readonly string[]).includes(status)) {
      if (Date.now() > deadline) throw new StepError("get-job", `job ${jobId} did not end in time; its last status was ${status}.`);
      await deps.sleep(poll);
      status = aws(deps, "get-job", ["amplify", "get-job", "--app-id", appId, "--branch-name", BRANCH, "--job-id", jobId, "--query", "job.summary.status", "--output", "text"], [uploadUrl]);
      if (!(JOB_STATUSES as readonly string[]).includes(status)) throw new StepError("get-job", "the AWS CLI answered with an unknown job status.");
      deps.log(`Job ${jobId}: ${status}.`);
    }
    if (status !== "SUCCEED") throw new StepError("get-job", `job ${jobId} ended with ${status}. The previous deployment stays live.`);

    const checks: DeployResult["checks"] = [];
    const get = async (path: string, want: "html" | "any"): Promise<string> => {
      const target = new URL(path, url);
      if (target.origin !== new URL(url).origin) throw new StepError("check", `${path} is not on ${url}.`);
      const response = await deps.fetch(target.toString());
      checks.push({ url: target.toString(), status: response.status });
      deps.log(`GET ${target.toString()}: ${response.status}`);
      if (response.status !== 200) throw new StepError("check", `${target.toString()} answered HTTP ${response.status}.`);
      const body = await response.text();
      if (want === "html" && !(response.headers.get("content-type") ?? "").includes("text/html")) throw new StepError("check", `${target.toString()} is not HTML.`);
      return body;
    };
    let home = "";
    for (const page of pages) {
      const body = await get(page, "html");
      if (page === "/") home = body;
    }
    const { styles, fonts } = await assetPaths(home, (path) => get(path, "any"));
    if (styles.length === 0) throw new StepError("check", "the home page links no stylesheet.");
    for (const font of fonts) await get(font, "any");
    deps.log(`Deployed ${app}: job ${jobId}, ${status}, ${url}`);
    return { jobId, status, url, checks };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const windows = process.platform === "win32";
  try {
    const app = parseAppArgument(process.argv.slice(2));
    await deploy(app, {
      root,
      run: (command, args) => {
        // pnpm is a .cmd file on Windows, which needs the shell; every argument here is fixed by this script.
        const result = spawnSync(command, args, { cwd: root, encoding: "utf8", shell: windows && command === "pnpm", stdio: command === "pnpm" ? ["ignore", "inherit", "inherit"] : "pipe" });
        return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
      },
      fetch: (target, init) => fetch(target, init),
      log: (line) => console.log(line),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
  } catch (error) {
    if (error instanceof StepError) console.error(`deploy-app: step "${error.step}" failed: ${error.message}`);
    else console.error(`deploy-app: ${scrub(error instanceof Error ? error.message : String(error))}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) await main();
