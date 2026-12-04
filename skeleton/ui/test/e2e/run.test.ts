/**
 * kit-ui tasks 9.1, 9.2 and 9.4: the root end-to-end commands (C42).
 */
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import leaseConfig from "../../../../apps/lease-check/app.config";
import { parseCommand, steps } from "../../e2e/run";

describe("parseCommand", () => {
  it("reads replay and record, with no further arguments", () => {
    expect(parseCommand(["replay"])).toEqual({ ok: true, command: { mode: "replay" } });
    expect(parseCommand(["record"])).toEqual({ ok: true, command: { mode: "record" } });
    expect(parseCommand(["replay", "extra"])).toMatchObject({ ok: false });
    expect(parseCommand([])).toMatchObject({ ok: false });
  });

  it("finds the app of a live address from its siteUrl, or from --app", () => {
    expect(parseCommand(["live", `${leaseConfig.siteUrl}/method/`])).toEqual({ ok: true, command: { mode: "live", app: "lease-check", baseURL: new URL(leaseConfig.siteUrl).origin } });
    expect(parseCommand(["live", inspectionConfig.siteUrl])).toMatchObject({ ok: true, command: { app: "inspection-finder" } });
    expect(parseCommand(["live", "https://preview.example.org", "--app", "inspection-finder"])).toEqual({ ok: true, command: { mode: "live", app: "inspection-finder", baseURL: "https://preview.example.org" } });
  });

  it("refuses a live address that is not https, unknown, or given with a wrong flag", () => {
    for (const args of [["live"], ["live", "http://example.org"], ["live", "not a url"], ["live", "https://example.org"], ["live", "https://example.org", "--app", "other"], ["live", "https://example.org", "--app"], ["live", "https://example.org", "--city", "nyc"]]) {
      expect(parseCommand(args), args.join(" ")).toMatchObject({ ok: false });
    }
  });
});

describe("steps", () => {
  it("builds both apps before replay and record, and runs Playwright with the mode", () => {
    for (const mode of ["replay", "record"] as const) {
      const [build, run] = steps({ mode });
      expect(build?.args).toEqual(["exec", "turbo", "run", "build", "--filter=@civic-data-kit/lease-check", "--filter=@civic-data-kit/inspection-finder"]);
      expect(run?.args.slice(0, 5)).toEqual(["exec", "playwright", "test", "--config", "e2e/playwright.config.ts"]);
      expect(run?.env).toEqual({ CDK_E2E_MODE: mode });
    }
    expect(steps({ mode: "record" })[1]?.args.slice(5)).toEqual(["--project", "lease-check-chromium-phone", "--project", "inspection-finder-chromium-phone"]);
  });

  it("runs live without a build, leaving out the tests tagged @replay, with the address only in the environment", () => {
    const all = steps({ mode: "live", app: "lease-check", baseURL: "https://preview.example.org" });
    expect(all).toHaveLength(1);
    expect(all[0]?.args.slice(5)).toEqual(["--grep-invert", "@replay"]);
    expect(all[0]?.env).toEqual({ CDK_E2E_MODE: "live", CDK_E2E_APP: "lease-check", CDK_E2E_BASE_URL: "https://preview.example.org" });
  });
});
