/**
 * Task 4.4: UiProvider and useUi, and the static check that no component holds a hard-coded user-facing string
 * (requirements 6.1 and 6.8).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findHardcodedStrings } from "../scripts/hardcoded-strings";
import { UiProvider, useUi } from "../src/provider";

const srcDir = join(import.meta.dirname, "..", "src");
const fixedNow = (): Date => new Date("2026-11-23T12:00:00Z");

function Probe(): string {
  const ui = useUi();
  return [
    ui.locale,
    ui.t("status.open"),
    ui.t("count.open", { count: 3 }),
    ui.date("2026-10-14"),
    ui.relative("2026-11-21T12:00:00Z"),
    ui.number(12345),
    ui.miles(482.8),
    ui.dateTime("2026-11-23T20:30:00Z"),
  ].join(" | ");
}

describe("UiProvider", () => {
  it("gives English text, formats and the fixed clock", () => {
    const html = renderToStaticMarkup(
      <UiProvider locale="en" now={fixedNow}>
        <Probe />
      </UiProvider>,
    );
    expect(html).toBe("en | Open | 3 open | Oct 14, 2026 | 2 days ago | 12,345 | 0.3 | Nov 23, 2026, 8:30 PM UTC");
  });

  it("gives Spanish text and formats", () => {
    const html = renderToStaticMarkup(
      <UiProvider locale="es" now={fixedNow}>
        <Probe />
      </UiProvider>,
    );
    expect(html).toContain("es | Abierto | 3 abiertos |");
    expect(html).toContain("anteayer");
    expect(html).not.toMatch(/\b(Open|days ago)\b/);
  });

  it("renders the same markup twice for the same clock, so a server and a browser agree", () => {
    const render = (): string =>
      renderToStaticMarkup(
        <UiProvider locale="en" now={fixedNow}>
          <Probe />
        </UiProvider>,
      );
    expect(render()).toBe(render());
  });

  it("fails clearly outside the provider", () => {
    expect(() => renderToStaticMarkup(<Probe />)).toThrow("useUi must be used inside <UiProvider>");
  });
});

describe("no hard-coded user-facing strings in components", () => {
  it("reports text between tags and string props that are planted in a file", () => {
    const planted: Array<[string, string]> = [
      ["JSX text", "<p>Check the building</p>"],
      ["JSX text", "<Button>\n  Search now\n</Button>"],
      ["string prop", '<img alt="A building" src={x} />'],
      ["string prop", '<button aria-label="Close the panel" />'],
      ["string prop", '<input placeholder="Type an address" />'],
    ];
    for (const [kind, source] of planted) {
      expect(findHardcodedStrings(source).map((f) => f.kind), source).toContain(kind);
    }
  });

  it("accepts text that comes from the catalogue or from props, and non-text attributes", () => {
    const fine = [
      "<p>{ui.t('empty.none')}</p>",
      "<p>{children}</p>",
      '<div className="rounded-card p-4" role="status" lang="es" data-testid="x" />',
      '<span aria-hidden="true">{count}</span>',
      "const [x] = useState<string>(initial);",
      "const C = createContext<Ui | undefined>(undefined);\n\nexport interface Props {",
      "const ui = useMemo<Ui>(() => ({ a }), [a]);",
      "const f = (a: Array<string>): Map<string, number> => new Map();",
      "<Button onPress={() => go()}>{label}</Button>",
    ];
    for (const source of fine) expect(findHardcodedStrings(source), source).toEqual([]);
  });

  function listComponentFiles(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) out.push(...listComponentFiles(full));
      else if (name.endsWith(".tsx") && !name.endsWith(".stories.tsx")) out.push(full);
    }
    return out;
  }

  const files = listComponentFiles(srcDir);
  it("scans at least the provider", () => {
    expect(files.map((f) => relative(srcDir, f))).toContain("provider.tsx");
  });
  for (const file of files) {
    it(`${relative(srcDir, file)} holds no hard-coded string`, () => {
      expect(findHardcodedStrings(readFileSync(file, "utf8"))).toEqual([]);
    });
  }
});
