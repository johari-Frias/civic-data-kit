import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { createAdapters } from "../src/adapters";
import { PortalError } from "../src/errors";
import type { AdapterContext, PortalType } from "../src/types";
import { FAKE_SOURCES, fakePortals, type FakePortal, type LogicalTable } from "./fake-portals";
import { REPO_ROOT, rejection } from "./recorded";

const quiet: AdapterContext = { sleep: async () => undefined, random: () => 0 };

const PORTALS: PortalType[] = ["socrata", "ckan", "arcgis"];

const TABLE: LogicalTable = {
  timezone: "America/New_York",
  columns: [
    { name: "place_id", kind: "text" },
    { name: "street", kind: "text", label: "Street name" },
  ],
  rows: [{ place_id: "P1", street: "MAIN ST" }],
};

/** One `fetch` for the three fake portals, which answer on different origins. */
function routed(fakes: Record<PortalType, FakePortal>): typeof fetch {
  const byOrigin = new Map<string, FakePortal>([
    ["https://data.example.org", fakes.socrata],
    ["https://ckan.example.org", fakes.ckan],
    ["https://services.example.org", fakes.arcgis],
  ]);
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const fake = byOrigin.get(url.origin);
    if (fake === undefined) throw new TypeError(`no fake portal answers on ${url.origin}`);
    return fake.fetch(input, init);
  }) as typeof fetch;
}

const kinds = (fakes: Record<PortalType, FakePortal>): Record<PortalType, string[]> => ({
  socrata: fakes.socrata.requests.map((r) => r.kind),
  ckan: fakes.ckan.requests.map((r) => r.kind),
  arcgis: fakes.arcgis.requests.map((r) => r.kind),
});

describe("createAdapters", () => {
  it("gives each source block the adapter of its own portal type", async () => {
    const fakes = fakePortals({ table: TABLE });
    const adapters = createAdapters({ ...quiet, fetch: routed(fakes) });
    const expected = [
      { fieldName: "place_id", name: "place_id", dataTypeName: "text" },
      { fieldName: "street", name: "Street name", dataTypeName: "text" },
    ];
    for (const portal of PORTALS) expect(await adapters.for(FAKE_SOURCES[portal]).listColumns(FAKE_SOURCES[portal]), portal).toEqual(expected);
    expect(kinds(fakes)).toEqual({ socrata: ["socrata:columns"], ckan: ["ckan:fields"], arcgis: ["arcgis:layer"] });
  });

  it("keeps one adapter per portal type for the life of the object, so its metadata cache is shared by every source block of that type", async () => {
    const fakes = fakePortals({ table: TABLE });
    const fetch = routed(fakes);
    const adapters = createAdapters({ ...quiet, fetch });
    const other = { ...FAKE_SOURCES.ckan, landingUrl: "https://data.example.org/d/other" };
    expect(adapters.for(other)).toBe(adapters.for(FAKE_SOURCES.ckan));
    expect(new Set(PORTALS.map((p) => adapters.for(FAKE_SOURCES[p]))).size).toBe(3);

    await adapters.for(FAKE_SOURCES.ckan).listColumns(FAKE_SOURCES.ckan);
    await adapters.for(other).listColumns(FAKE_SOURCES.ckan);
    expect(fakes.ckan.requests).toHaveLength(1);

    const fresh = createAdapters({ ...quiet, fetch });
    expect(fresh.for(FAKE_SOURCES.ckan)).not.toBe(adapters.for(FAKE_SOURCES.ckan));
    await fresh.for(FAKE_SOURCES.ckan).listColumns(FAKE_SOURCES.ckan);
    expect(fakes.ckan.requests).toHaveLength(2);
  });

  it("refuses, through the chosen adapter, a source block of another form with invalid-query before any request", async () => {
    const fakes = fakePortals({ table: TABLE });
    const adapters = createAdapters({ ...quiet, fetch: routed(fakes) });
    const query = { text: "MAIN", limit: 5, columns: ["place_id", "street"], blockedFields: [], address: "street" };
    for (const [chosen, given] of [
      ["socrata", "ckan"],
      ["ckan", "arcgis"],
      ["arcgis", "socrata"],
    ] as const) {
      const adapter = adapters.for(FAKE_SOURCES[chosen]);
      expect(await rejection(adapter.listColumns(FAKE_SOURCES[given]))).toMatchObject({ name: "PortalError", code: "invalid-query", portal: chosen, attempts: 0 });
      expect(await rejection(adapter.searchAddresses(FAKE_SOURCES[given], query))).toBeInstanceOf(PortalError);
    }
    expect(kinds(fakes)).toEqual({ socrata: [], ckan: [], arcgis: [] });
  });
});

// ---------------------------------------------------------------- requirement 1.2

/**
 * The repository's code folders (build-spec section 3). Requirement 1.2 says that no code outside
 * `skeleton/adapters` branches on the portal type, so the scan reads every one of them, and `src/adapters.ts`
 * is the only file allowed to choose by portal type.
 */
const SCANNED_FOLDERS = ["skeleton", "apps", "services", "infra", "scripts"];
const ALLOWED_FILE = "skeleton/adapters/src/adapters.ts";

const CODE_FILE_RE = /\.(?:[cm]?[jt]sx?|py)$/;
/** Folders that hold no source code of the kit: dependencies, build output, caches, and test code. */
const SKIPPED_FOLDERS = new Set([
  "node_modules",
  ".turbo",
  ".git",
  "dist",
  "build",
  ".next",
  "out",
  "cdk.out",
  "coverage",
  "storybook-static",
  "__pycache__",
  ".venv",
  ".pytest_cache",
  ".hypothesis",
  "test",
  "tests",
  "__tests__",
  "live",
  "fixtures",
]);
/**
 * Test code is not scanned: fake portals and scripted adapters stand in for each portal type, so they must
 * know which one they imitate. They are not part of the kit.
 */
const TEST_FILE_RE = /\.(?:test|spec|live)\.[cm]?[jt]sx?$|^test_.*\.py$|_test\.py$|^conftest\.py$/;

/** Every source file under `folder`, as a path from the repository root with `/`. */
function sourceFiles(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      // Links (pnpm's junctions among them) are never followed.
      if (entry.isSymbolicLink()) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name)) walk(path);
      } else if (entry.isFile() && CODE_FILE_RE.test(entry.name) && !TEST_FILE_RE.test(entry.name)) {
        out.push(relative(REPO_ROOT, path).split("\\").join("/"));
      }
    }
  };
  const root = join(REPO_ROOT, folder);
  if (existsSync(root)) walk(root);
  return out.sort();
}

/** Ways code chooses behaviour by portal type, in TypeScript, JavaScript and Python. */
const CHOICE_RULES: ReadonlyArray<{ rule: string; re: RegExp }> = [
  { rule: "compares portal with a value", re: /\bportal\b["'\])]*\s*(?:===|!==|==|!=)|(?:===|!==|==|!=)\s*[\w$.?]*(?:\[\s*["'])?\bportal\b/ },
  { rule: "compares a portal type with a value", re: /["'](?:socrata|ckan|arcgis)["']\s*(?:===|!==|==|!=)|(?:===|!==|==|!=)\s*["'](?:socrata|ckan|arcgis)["']/ },
  { rule: "has a case label for a portal type", re: /\bcase\s+["'](?:socrata|ckan|arcgis)["']/ },
  { rule: "switches or matches on portal", re: /\bswitch\s*\([^)]*\bportal\b|^\s*match\s+.*\bportal\b/ },
  { rule: "looks a value up by portal", re: /\[\s*[\w$.?]*\bportal\b\s*\]|\[\s*[\w$.?]*\[\s*["']portal["']\s*\]\s*\]/ },
  { rule: "tests portal for membership", re: /\.includes\(\s*[\w$.?]*\bportal\b|\bportal\b["'\])]*\s+(?:not\s+)?in\s*[(\[{]/ },
];

interface Finding {
  file: string;
  line: number;
  rule: string;
}

function findChoices(file: string, text: string): Finding[] {
  const findings: Finding[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const { rule, re } of CHOICE_RULES) if (re.test(line)) findings.push({ file, line: i + 1, rule });
  });
  return findings;
}

const rulesIn = (line: string): string[] => findChoices("planted", line).map((f) => f.rule);

describe("only src/adapters.ts chooses behaviour by portal type (requirement 1.2)", () => {
  it("recognises each way of choosing by portal type, in TypeScript and in Python", () => {
    const planted: Array<[string, string]> = [
      ['if (source.portal === "ckan") {', "compares portal with a value"],
      ['if (mapping.source.portal !== "socrata") return;', "compares portal with a value"],
      ["const same = other === source.portal;", "compares portal with a value"],
      ['if source["portal"] == "arcgis":', "compares portal with a value"],
      ['if source.get("portal") != "ckan":', "compares portal with a value"],
      ['const isCkan = kind === "ckan";', "compares a portal type with a value"],
      ['if "socrata" == form:', "compares a portal type with a value"],
      ['  case "socrata":', "has a case label for a portal type"],
      ["  case 'arcgis':", "has a case label for a portal type"],
      ["switch (source.portal) {", "switches or matches on portal"],
      ['match source["portal"]:', "switches or matches on portal"],
      ["const make = FACTORIES[source.portal];", "looks a value up by portal"],
      ['adapter = ADAPTERS[source["portal"]]', "looks a value up by portal"],
      ['if (["socrata", "ckan"].includes(source.portal)) {', "tests portal for membership"],
      ['if source["portal"] in ("socrata", "ckan"):', "tests portal for membership"],
    ];
    for (const [line, rule] of planted) expect(rulesIn(line), line).toContain(rule);
  });

  it("finds nothing in code that only names, passes or stores a portal type", () => {
    const harmless = [
      "const portal: PortalType = source.portal;",
      "if (outcome.portalCode !== undefined) init.portalCode = outcome.portalCode;",
      'export type PortalType = Source["portal"];',
      'throw new PortalError({ code: "unsupported", portal: "arcgis", endpoint, attempts: 0 });',
      'export const CkanSourceSchema = z.strictObject({ portal: z.literal("ckan") });',
      "const dir = join(options.root, ...FIXTURES_DIR, portal);",
      "for portal in PORTALS:",
      " * Reads the portal-adapters design, section 7.1.",
    ];
    for (const line of harmless) expect(rulesIn(line), line).toEqual([]);
  });

  it("reads the source files of the kit's code folders and no test code", () => {
    const files = SCANNED_FOLDERS.flatMap(sourceFiles);
    expect(files).toEqual(
      expect.arrayContaining([
        ALLOWED_FILE,
        "skeleton/adapters/src/socrata.ts",
        "skeleton/adapters/src/ckan.ts",
        "skeleton/adapters/src/arcgis.ts",
        "skeleton/adapters/scripts/record-fixtures.ts",
        "skeleton/core/src/mapping.ts",
        "scripts/privacy.ts",
      ]),
    );
    expect(files.filter((f) => /\/(?:test|live|node_modules)\/|\.test\./.test(f))).toEqual([]);
  });

  it("finds the switch in src/adapters.ts, and no choice by portal type in any other file", () => {
    const findings = SCANNED_FOLDERS.flatMap(sourceFiles).flatMap((file) => findChoices(file, readFileSync(join(REPO_ROOT, file), "utf8")));
    const allowed = findings.filter((f) => f.file === ALLOWED_FILE);
    expect(allowed.filter((f) => f.rule === "has a case label for a portal type")).toHaveLength(3);
    expect(allowed.some((f) => f.rule === "switches or matches on portal")).toBe(true);
    expect(findings.filter((f) => f.file !== ALLOWED_FILE)).toEqual([]);
  });
});
