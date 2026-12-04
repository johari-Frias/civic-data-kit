/**
 * Property KU2, static part (kit-ui task 18.1; requirements 2.4, 2.5, 19.1, 20.1, 21.1, 22.1, 24.3; design.md
 * "Switches (KU2, static part)"). For every one of the 64 combinations of the six switches, each screen rendered to
 * markup contains a switched part exactly when its switch is on, and every other part of the screen is unchanged; a
 * scan checks that `src/screens/optional/` is reached only through a dynamic `import()`.
 *
 * What "a switched part" is in this version:
 * - `lang.es`: the language switch (a link with `hreflang`), in Home's top bar and in the footer of the other screens.
 * - `ai.explain`, `ai.ask`, `map` (report parts `ai`, `ask`, `map`) and `comparison` with `warehouse` (report part
 *   `comparison`, and the comparison section of Method and sources): their parts are built by kit-ui task 19, after
 *   the services they need exist. Until then a switch that is on with its part listed makes the screen refuse to
 *   render, naming the part, so `next build` fails and nothing half-built is shipped; with the switch off the part is
 *   left out and its wording never appears. Task 19 replaces each refusal with the part.
 * - `warehouse` alone changes only the driver (task 19.1), which no screen draws.
 * The dynamic part of KU2 (requests only to the page's origin and the app's portals) is in the journeys' fixture.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { UiProvider } from "../../src/provider";
import type { AppMessages } from "../../src/screens/app-messages";
import { checkAppConfig, FEATURE_SWITCHES, type AppConfig, type FeatureSwitch, type ReportPart } from "../../src/screens/config";
import { HomeScreen } from "../../src/screens/home";
import { reportView } from "../../src/screens/logic/report-view";
import { MethodScreen } from "../../src/screens/method";
import { PART_SWITCHES, renderedParts, ReportFrame, ReportScreen } from "../../src/screens/report";
import { SavedScreen } from "../../src/screens/saved";
import { citiesOf, reportArb, RUNS } from "./report-arbitraries";

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#x27;");
const NOW = () => new Date("2026-12-04T00:00:00Z");
const render = (node: ReactNode): string => renderToStaticMarkup(<UiProvider locale="en" now={NOW}>{node}</UiProvider>);

type Switches = Record<FeatureSwitch, boolean>;

/** Every combination of the six switches, 64 in all. */
const COMBINATIONS: Switches[] = Array.from({ length: 2 ** FEATURE_SWITCHES.length }, (_, n) => Object.fromEntries(FEATURE_SWITCHES.map((name, i) => [name, ((n >> i) & 1) === 1])) as Switches);
const ALL_OFF = Object.fromEntries(FEATURE_SWITCHES.map((name) => [name, false])) as Switches;

/** The service each switch needs (requirement 2.3), at addresses used by these tests only. */
const SERVICES: ReadonlyArray<[FeatureSwitch, keyof AppConfig["services"], string]> = [
  ["warehouse", "warehouseUrl", "https://warehouse.test.example"],
  ["comparison", "warehouseUrl", "https://warehouse.test.example"],
  ["ai.explain", "explainUrl", "https://explain.test.example"],
  ["ai.ask", "askUrl", "https://ask.test.example"],
  ["map", "mapStyleUrl", "https://map.test.example/style.json"],
];

/** The app's configuration with these switches, the services they need, and the report parts given. */
function configWith(base: AppConfig, switches: Switches, parts: readonly ReportPart[] = base.report.parts): AppConfig {
  const services: AppConfig["services"] = {};
  for (const [name, key, url] of SERVICES) if (switches[name]) services[key] = url;
  return { ...base, switches: { ...switches }, services, report: { parts: [...parts] } };
}

/** The parts behind switches, which no app lists while they are not built (kit-ui task 19). */
const SWITCHED_PARTS = Object.keys(PART_SWITCHES) as ReportPart[];
const partOn = (part: ReportPart, switches: Switches): boolean => (PART_SWITCHES[part] ?? []).every((name) => switches[name]);

/** The wording only a switched part shows: none of it may appear while the part is off. */
const SWITCHED_WORDING = [en["ai.label"], en["ai.loading"], en["ai.unavailable"], en["map.label"], en["map.unavailable"], en["comparison.heading"], en["screen.method.comparison.heading"]].map(escaped);
const hasLanguageSwitch = (html: string): boolean => /hreflang=/i.test(html);
/** The markup without the language switch's links, to compare a screen with and without `lang.es`. */
const withoutLanguageSwitch = (html: string): string => html.replace(/<a\b[^>]*hreflang=[^>]*>[\s\S]*?<\/a>/gi, "");

const apps = [
  { name: "lease-check", config: leaseConfig, messages: leaseEn as AppMessages },
  { name: "inspection-finder", config: inspectionConfig, messages: inspectionEn as AppMessages },
] as const;

describe.each(apps)("KU2, static part, for $name", ({ name, config: base, messages }) => {
  const { bundles, cities } = citiesOf(name);
  const screens = {
    home: (config: AppConfig) => render(<HomeScreen config={config} messages={messages} bundles={bundles} />),
    report: (config: AppConfig) => render(<ReportScreen config={config} messages={messages} bundles={bundles} />),
    method: (config: AppConfig) => render(<MethodScreen config={config} messages={messages} bundles={bundles} />),
    saved: (config: AppConfig) => render(<SavedScreen config={config} messages={messages} bundles={bundles} />),
  };
  const baseline = Object.fromEntries(Object.entries(screens).map(([screen, draw]) => [screen, draw(configWith(base, ALL_OFF))])) as Record<keyof typeof screens, string>;

  it("the app ships with every switch off and lists no part behind a switch (requirement 2.6)", () => {
    expect(base.switches).toEqual(ALL_OFF);
    expect(base.report.parts.filter((p) => SWITCHED_PARTS.includes(p))).toEqual([]);
  });

  it("every combination: a configuration is refused exactly when comparison is on without the warehouse", () => {
    for (const switches of COMBINATIONS) {
      const config = configWith(base, switches);
      if (switches.comparison && !switches.warehouse) expect(() => checkAppConfig(config)).toThrow('needs the "warehouse" switch on');
      else expect(checkAppConfig(config)).toEqual(config);
    }
  });

  it("every combination, every screen: the language switch exactly when lang.es is on, no other switched part, the rest unchanged", { timeout: 60_000 }, () => {
    for (const switches of COMBINATIONS) {
      if (switches.comparison && !switches.warehouse) continue;
      const config = configWith(base, switches);
      for (const [screen, draw] of Object.entries(screens) as Array<[keyof typeof screens, (c: AppConfig) => string]>) {
        if (screen === "method" && switches.comparison && switches.warehouse) {
          expect(() => draw(config), `${screen} with the comparison on`).toThrow("no comparison section until kit-ui task 19.5");
          continue;
        }
        const html = draw(config);
        expect(hasLanguageSwitch(html), `${screen}: language switch with lang.es ${String(switches["lang.es"])}`).toBe(switches["lang.es"]);
        for (const text of SWITCHED_WORDING) expect(html, `${screen} shows a switched part's wording`).not.toContain(text);
        expect(withoutLanguageSwitch(html), `${screen} changed beyond its switched parts`).toBe(withoutLanguageSwitch(baseline[screen]));
        if (!switches["lang.es"]) expect(html).toBe(baseline[screen]);
      }
    }
  });

  it("any combination and any report: each switched part is drawn exactly when its switches are on, the rest unchanged", { timeout: 120_000 }, () => {
    const listed = fc.subarray(SWITCHED_PARTS);
    const switchesArb = fc.constantFrom(...COMBINATIONS.filter((s) => !s.comparison || s.warehouse));
    fc.assert(
      fc.property(switchesArb, listed, reportArb(cities), (switches, extra, { city, report }) => {
        const config = configWith(base, switches, [...base.report.parts, ...extra]);
        const on = extra.filter((part) => partOn(part, switches));
        if (on.length > 0) {
          // Not built yet (task 19): the screen refuses to render, naming each part, so the build fails.
          expect(() => renderedParts(config)).toThrow(new RegExp(on.map((p) => `"${p}"`).join(", ")));
          return;
        }
        expect(renderedParts(config)).toEqual(base.report.parts);
        const view = reportView(report, { city, glossary: [], messages, locale: "en" });
        const frame = (c: AppConfig): string =>
          render(<ReportFrame config={c} messages={messages} cities={cities} phase={{ kind: "ready", target: { city: city.city.key, placeId: "nyc:test-place:1" }, view }} hash="" onRetry={() => undefined} />);
        const html = frame(config);
        expect(hasLanguageSwitch(html)).toBe(switches["lang.es"]);
        for (const text of SWITCHED_WORDING) expect(html).not.toContain(text);
        expect(withoutLanguageSwitch(html)).toBe(withoutLanguageSwitch(frame(configWith(base, ALL_OFF))));
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The scan: code under src/screens/optional/ is loaded only through a dynamic import() (requirement 2.4).

const UI_ROOT = join(import.meta.dirname, "..", "..");
const REPO_ROOT = join(UI_ROOT, "..", "..");
const OPTIONAL = join(UI_ROOT, "src", "screens", "optional");

/** True when an import specifier, written in `file`, names a file under `src/screens/optional/`. */
function reachesOptional(specifier: string, file: string): boolean {
  if (specifier.startsWith(".")) {
    const rel = relative(OPTIONAL, resolve(dirname(file), specifier));
    return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
  }
  return /(^|\/)screens\/optional(\/|$)/.test(specifier);
}

/**
 * The static imports of `source` (written in `file`) that load code under `src/screens/optional/`: `import … from`,
 * `export … from`, a bare `import "…"` and `require(…)`. `import type` and `export type` load nothing and are allowed,
 * as is `import("…")`. A file inside `optional/` may import its neighbours: it is itself loaded dynamically.
 */
function staticOptionalImports(source: string, file: string): string[] {
  // "." from the file is its own folder.
  if (reachesOptional(".", file)) return [];
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const found: string[] = [];
  const patterns = [/^\s*(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s*["']([^"']+)["']/gm, /^\s*import\s*["']([^"']+)["']/gm, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g];
  for (const pattern of patterns) for (const match of code.matchAll(pattern)) if (reachesOptional(match[1] as string, file)) found.push(match[0].trim());
  return found;
}

/** Every TypeScript file under `dir`, leaving out installed packages and build output. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === "node_modules" || entry === "out" || entry === ".next" || entry === ".turbo") return [];
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts|cts)$/.test(entry) ? [path] : [];
  });
}

describe("KU2, static part: src/screens/optional/ only through import()", () => {
  const screen = join(UI_ROOT, "src", "screens", "report.tsx");
  const inOptional = join(OPTIONAL, "ai.tsx");

  it("the scan finds each kind of static import into optional/, and allows the others", () => {
    expect(staticOptionalImports('import { AiPart } from "./optional/ai";', screen)).toHaveLength(1);
    expect(staticOptionalImports('import {\n  AiPart,\n  AskPart,\n} from "./optional/ai";', screen)).toHaveLength(1);
    expect(staticOptionalImports('export { AiPart } from "./optional/ai";', screen)).toHaveLength(1);
    expect(staticOptionalImports('export * from "./optional";', screen)).toHaveLength(1);
    expect(staticOptionalImports('import "./optional/map";', screen)).toHaveLength(1);
    expect(staticOptionalImports('const m = require("./optional/map");', screen)).toHaveLength(1);
    expect(staticOptionalImports('import { type AiView } from "./optional/ai";', screen)).toHaveLength(1);
    expect(staticOptionalImports('import { x } from "@civic-data-kit/ui/src/screens/optional/ai";', join(REPO_ROOT, "apps", "lease-check", "app", "page.tsx"))).toHaveLength(1);
    expect(staticOptionalImports('import { x } from "../screens/optional/ai";', join(UI_ROOT, "src", "components", "a.tsx"))).toHaveLength(1);

    expect(staticOptionalImports('const { AiPart } = await import("./optional/ai");', screen)).toEqual([]);
    expect(staticOptionalImports('const load = () => import("./optional/map");', screen)).toEqual([]);
    expect(staticOptionalImports('import type { AiView } from "./optional/ai";', screen)).toEqual([]);
    expect(staticOptionalImports('export type { AiView } from "./optional/ai";', screen)).toEqual([]);
    expect(staticOptionalImports('import { x } from "./optionally";', screen)).toEqual([]);
    expect(staticOptionalImports('import { x } from "./report/optional-note";', screen)).toEqual([]);
    expect(staticOptionalImports('// import { AiPart } from "./optional/ai";\n/* import "./optional/map"; */', screen)).toEqual([]);
    expect(staticOptionalImports('import { helper } from "./shared";', inOptional)).toEqual([]);
  });

  it("no file of skeleton/ui or of either app loads optional/ statically", () => {
    const files = [...sourceFiles(join(UI_ROOT, "src")), ...sourceFiles(join(UI_ROOT, "server")), ...sourceFiles(join(REPO_ROOT, "apps", "lease-check")), ...sourceFiles(join(REPO_ROOT, "apps", "inspection-finder"))];
    expect(files.length).toBeGreaterThan(50);
    const problems = files.flatMap((file) => staticOptionalImports(readFileSync(file, "utf8"), file).map((line) => `${relative(REPO_ROOT, file)}: ${line}`));
    expect(problems).toEqual([]);
  });
});
