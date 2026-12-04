/**
 * lease-check task 7.1: the deployment script, with no AWS call and no network (requirements 15.1, 15.3, 15.5).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, describe, expect, it } from "vitest";
import { AMPLIFY_APPS, deploy, pagePaths, parseAppArgument, scrub, StepError, zipOut, type DeployDeps } from "./deploy-app";

const work = mkdtempSync(join(tmpdir(), "cdk-deploy-test-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

function writeOut(root: string, app: string): void {
  const out = join(root, "apps", app, "out");
  mkdirSync(join(out, "report"), { recursive: true });
  mkdirSync(join(out, "_next", "static", "css"), { recursive: true });
  writeFileSync(join(out, "index.html"), '<html><head><link rel="stylesheet" href="/_next/static/css/app.css" data-precedence="next"/></head><body>Home</body></html>');
  writeFileSync(join(out, "report", "index.html"), "<html><body>Report</body></html>");
  writeFileSync(join(out, "404.html"), "<html><body>Not found</body></html>");
  writeFileSync(join(out, "_next", "static", "css", "app.css"), "@font-face{src:url(/_next/static/media/a.woff2) format('woff2')}@font-face{src:url(../media/b.woff2)}");
}

describe("parseAppArgument", () => {
  it("takes exactly one of the two app keys", () => {
    expect(parseAppArgument(["lease-check"])).toBe("lease-check");
    expect(parseAppArgument(["--", "inspection-finder"])).toBe("inspection-finder");
    for (const bad of [[], ["lease"], ["lease-check", "inspection-finder"], ["toString"], ["third-app"]]) {
      expect(() => parseAppArgument(bad), bad.join(" ")).toThrow(StepError);
    }
  });
});

describe("AMPLIFY_APPS", () => {
  it("holds the two app IDs of decision 014 and their main-branch addresses", () => {
    expect(AMPLIFY_APPS).toEqual({
      "lease-check": { appId: "d1fslx9m5womam", url: "https://main.d1fslx9m5womam.amplifyapp.com" },
      "inspection-finder": { appId: "d2hc4syzeeboag", url: "https://main.d2hc4syzeeboag.amplifyapp.com" },
    });
  });
});

describe("zipOut", () => {
  it("zips the contents of out/ with relative, forward-slash paths and index.html at the root", () => {
    const root = join(work, "zip");
    writeOut(root, "lease-check");
    const entries = unzipSync(zipOut(join(root, "apps", "lease-check", "out")));
    expect(Object.keys(entries).sort()).toEqual(["404.html", "_next/static/css/app.css", "index.html", "report/index.html"]);
    for (const name of Object.keys(entries)) {
      expect(name).not.toMatch(/\\|^\/|^out\//);
    }
    expect(strFromU8(entries["report/index.html"] as Uint8Array)).toBe("<html><body>Report</body></html>");
  });
});

describe("pagePaths", () => {
  it("gives the address of each page the build wrote", () => {
    expect(pagePaths(["404.html", "_next/x.js", "index.html", "method/index.html", "report/index.html"])).toEqual(["/", "/method/", "/report/"]);
  });
});

describe("scrub", () => {
  it("removes ARNs, 12-digit numbers, URLs with a query and given secrets", () => {
    const text = "User: arn:aws:iam::123456789012:user/deployer is not authorized; account 123456789012; see https://bucket.s3.amazonaws.com/x.zip?X-Amz-Signature=abc and SECRET";
    const out = scrub(text, ["SECRET"]);
    expect(out).not.toMatch(/\d{12}|arn:aws|X-Amz|SECRET/);
  });
});

/** Fake AWS CLI, upload and site, recording every call. */
function fakeDeps(root: string, statuses: string[], uploadStatus = 200): { deps: DeployDeps; lines: string[]; calls: string[][] } {
  const lines: string[] = [];
  const calls: string[][] = [];
  const uploadUrl = "https://aws-amplify-deployments.s3.us-east-2.amazonaws.com/job/1.zip?X-Amz-Security-Token=TOKEN123&X-Amz-Signature=SIG456";
  const site: Record<string, { type: string; body: string }> = {
    "/": { type: "text/html; charset=utf-8", body: '<html><head><link rel="stylesheet" href="/_next/static/css/app.css" data-precedence="next"/></head></html>' },
    "/report/": { type: "text/html", body: "<html></html>" },
    "/_next/static/css/app.css": { type: "text/css", body: "@font-face{src:url(/_next/static/media/a.woff2)}@font-face{src:url(../media/b.woff2)}" },
    "/_next/static/media/a.woff2": { type: "font/woff2", body: "" },
    "/_next/static/media/b.woff2": { type: "font/woff2", body: "" },
  };
  const deps: DeployDeps = {
    root,
    pollMs: 1,
    run: (command, args) => {
      calls.push([command, ...args]);
      if (command === "pnpm") return { status: 0, stdout: "", stderr: "" };
      if (args[1] === "create-deployment") return { status: 0, stdout: JSON.stringify({ jobId: "7", zipUploadUrl: uploadUrl }), stderr: "" };
      if (args[1] === "start-deployment") return { status: 0, stdout: "PENDING\n", stderr: "" };
      return { status: 0, stdout: `${statuses.shift() ?? "SUCCEED"}\n`, stderr: "" };
    },
    fetch: async (url, init) => {
      if (init?.method === "PUT") return { status: uploadStatus, headers: { get: () => null }, text: async () => "" };
      const page = site[new URL(url).pathname];
      return page === undefined
        ? { status: 404, headers: { get: () => "text/html" }, text: async () => "" }
        : { status: 200, headers: { get: (n: string) => (n.toLowerCase() === "content-type" ? page.type : null) }, text: async () => page.body };
    },
    log: (line) => lines.push(line),
    sleep: async () => undefined,
  };
  return { deps, lines, calls };
}

describe("deploy", () => {
  it("creates, uploads, starts and waits for the job, checks the site, and never prints the upload URL", async () => {
    const root = join(work, "ok");
    writeOut(root, "lease-check");
    const { deps, lines, calls } = fakeDeps(root, ["RUNNING", "SUCCEED"]);
    const result = await deploy("lease-check", deps);
    expect(result.jobId).toBe("7");
    expect(result.status).toBe("SUCCEED");
    expect(result.checks.map((c) => new URL(c.url).pathname)).toEqual(["/", "/report/", "/_next/static/css/app.css", "/_next/static/media/a.woff2", "/_next/static/media/b.woff2"]);
    for (const line of lines) expect(line).not.toMatch(/amazonaws|X-Amz|TOKEN123|SIG456/);
    const aws = calls.filter((c) => c[0] === "aws");
    expect(aws.map((c) => c[2])).toEqual(["create-deployment", "start-deployment", "get-job", "get-job"]);
    for (const c of aws) {
      expect(c).toContain("--query");
      expect(c.slice(3, 7)).toEqual(["--app-id", "d1fslx9m5womam", "--branch-name", "main"]);
    }
    expect(aws[1]).toContain("--job-id");
  });

  it("stops at a failed job and names the step", async () => {
    const root = join(work, "failed");
    writeOut(root, "inspection-finder");
    const { deps } = fakeDeps(root, ["FAILED"]);
    await expect(deploy("inspection-finder", deps)).rejects.toMatchObject({ step: "get-job" });
  });

  it("stops at a failed upload", async () => {
    const root = join(work, "upload");
    writeOut(root, "lease-check");
    const { deps } = fakeDeps(root, [], 403);
    await expect(deploy("lease-check", deps)).rejects.toMatchObject({ step: "upload" });
  });

  it("prints AWS CLI errors without an ARN or an account number", async () => {
    const root = join(work, "denied");
    writeOut(root, "lease-check");
    const { deps } = fakeDeps(root, []);
    deps.run = (command) =>
      command === "pnpm" ? { status: 0, stdout: "", stderr: "" } : { status: 254, stdout: "", stderr: "An error occurred (AccessDenied): arn:aws:iam::123456789012:user/x is not allowed" };
    const error = (await deploy("lease-check", deps).catch((e: unknown) => e)) as StepError;
    expect(error.step).toBe("create-deployment");
    expect(error.message).not.toMatch(/\d{12}|arn:aws/);
  });

  it("stops when the build wrote no out/index.html", async () => {
    const root = join(work, "nobuild");
    mkdirSync(join(root, "apps", "lease-check"), { recursive: true });
    const { deps } = fakeDeps(root, []);
    await expect(deploy("lease-check", deps)).rejects.toMatchObject({ step: "build" });
  });
});
