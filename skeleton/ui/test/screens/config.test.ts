/** kit-ui task 2.1: the rules of design.md "App configuration" (requirements 2.1, 2.2, 2.3, 2.6). */
import { describe, expect, it } from "vitest";
import { AppConfigSchema, FEATURE_SWITCHES, checkAppConfig, isOn, type AppConfig } from "../../src/screens/config";

const allOff = Object.fromEntries(FEATURE_SWITCHES.map((s) => [s, false])) as AppConfig["switches"];

function config(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    app: "lease-check",
    siteUrl: "https://main.d1fslx9m5womam.amplifyapp.com",
    otherAppUrl: "https://main.d2hc4syzeeboag.amplifyapp.com",
    switches: { ...allOff },
    services: {},
    report: { parts: ["address", "summary", "records", "sources"] },
    search: { placeKind: "building" },
    ...overrides,
  };
}

const problems = (value: unknown): string[] => {
  const parsed = AppConfigSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("AppConfigSchema", () => {
  it("accepts a configuration with every switch off and no services", () => {
    expect(problems(config())).toEqual([]);
  });

  it("is strict: an unknown key fails", () => {
    expect(problems({ ...config(), extra: true })).not.toEqual([]);
    expect(problems({ ...config(), services: { otherUrl: "https://x.example" } })).not.toEqual([]);
  });

  it("needs all six switches, each true or false", () => {
    const { map: _map, ...five } = allOff;
    expect(problems(config({ switches: five as AppConfig["switches"] }))).not.toEqual([]);
    expect(problems({ ...config(), switches: { ...allOff, map: "no" } })).not.toEqual([]);
  });

  it("needs absolute https URLs", () => {
    for (const bad of ["http://main.example.com", "/relative", "main.example.com", ""]) {
      expect(problems(config({ siteUrl: bad })), bad).toContain("siteUrl: must be an absolute https URL");
      expect(problems(config({ otherAppUrl: bad })), bad).toContain("otherAppUrl: must be an absolute https URL");
      expect(problems(config({ services: { explainUrl: bad } })), bad).toContain("services.explainUrl: must be an absolute https URL");
    }
  });

  it("needs the service of every switch that is on", () => {
    const cases: Array<[keyof AppConfig["switches"], keyof AppConfig["services"]]> = [
      ["warehouse", "warehouseUrl"],
      ["ai.explain", "explainUrl"],
      ["ai.ask", "askUrl"],
      ["map", "mapStyleUrl"],
    ];
    for (const [name, service] of cases) {
      expect(problems(config({ switches: { ...allOff, [name]: true } })), name).toEqual([`services.${service}: is required while the "${name}" switch is on`]);
      expect(problems(config({ switches: { ...allOff, [name]: true }, services: { [service]: "https://service.example" } })), name).toEqual([]);
    }
  });

  it("refuses the comparison without its warehouse address and without the warehouse switch", () => {
    const on = { ...allOff, comparison: true };
    expect(problems(config({ switches: on }))).toEqual([
      'services.warehouseUrl: is required while the "comparison" switch is on',
      'switches.comparison: needs the "warehouse" switch on, because the comparison comes from the warehouse',
    ]);
    expect(problems(config({ switches: { ...on, warehouse: true }, services: { warehouseUrl: "https://api.example" } }))).toEqual([]);
  });

  it("lists each report part once, from the known parts, and at least one", () => {
    expect(problems(config({ report: { parts: ["address", "summary", "address"] } }))).toEqual(['report.parts.2: lists "address" more than once']);
    expect(problems({ ...config(), report: { parts: ["address", "chart"] } })).not.toEqual([]);
    expect(problems(config({ report: { parts: [] } }))).toEqual(["report.parts: must list at least one part"]);
  });

  it("knows only the two apps and the two place kinds", () => {
    expect(problems({ ...config(), app: "third-app" })).not.toEqual([]);
    expect(problems({ ...config(), search: { placeKind: "person" } })).not.toEqual([]);
  });
});

describe("checkAppConfig", () => {
  it("returns a valid configuration", () => {
    expect(checkAppConfig(config())).toEqual(config());
  });
  it("throws with every field and its problem named, so the build fails", () => {
    expect(() => checkAppConfig(config({ siteUrl: "http://x", switches: { ...allOff, map: true } }))).toThrow(
      /The app configuration is invalid:\n {2}siteUrl: must be an absolute https URL\n {2}services\.mapStyleUrl: is required while the "map" switch is on/,
    );
  });
});

describe("isOn", () => {
  it("reads each switch", () => {
    for (const name of FEATURE_SWITCHES) {
      expect(isOn(config(), name)).toBe(false);
      expect(isOn(config({ switches: { ...allOff, [name]: true } }), name)).toBe(true);
    }
  });
});
