import fc from "fast-check";
import { requestedColumns } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import { validateRowQuery, validateSearchQuery } from "../src/rows";
import { cleanSearchText } from "../src/search";
import { adversarialText, BLOCKED_COLUMNS, equalsValue, MARK, mappingSetArb, rowQueryArb, RUNS, searchQueryArb, tableArb, UNREQUESTED_COLUMN } from "./arbitraries";

const at = { portal: "socrata" as const, endpoint: "https://data.example.org/resource/abcd-1234.json" };
const marked = new Set<string>([...BLOCKED_COLUMNS, UNREQUESTED_COLUMN]);

describe("the generators", () => {
  it("give mappings that differ only in source, and request no blocked or marked column", () => {
    fc.assert(
      fc.property(mappingSetArb, ({ byPortal }) => {
        const { source: _s, ...socrata } = byPortal.socrata;
        const { source: _c, ...ckan } = byPortal.ckan;
        const { source: _a, ...arcgis } = byPortal.arcgis;
        expect(ckan).toEqual(socrata);
        expect(arcgis).toEqual(socrata);
        expect([byPortal.socrata.source.portal, byPortal.ckan.source.portal, byPortal.arcgis.source.portal]).toEqual(["socrata", "ckan", "arcgis"]);
        for (const c of requestedColumns(byPortal.socrata)) expect(marked.has(c), c).toBe(false);
      }),
      RUNS,
    );
  });

  it("give tables whose values suit their column kinds, with marks only in blocked and unrequested columns", () => {
    fc.assert(
      fc.property(tableArb, ({ table }) => {
        for (const row of table.rows) {
          for (const column of table.columns) {
            const v = row[column.name] ?? null;
            if (v === null) continue;
            if (column.kind === "number") expect(Number.isFinite(v)).toBe(true);
            else if (column.kind === "date") expect(String(v)).toMatch(/^\d{4}-\d{2}-\d{2}T(09|1[0-7]):\d{2}:\d{2}$/);
            else expect(typeof v).toBe("string");
            expect(String(v).includes(MARK), column.name).toBe(marked.has(column.name));
          }
        }
      }),
      RUNS,
    );
  });

  it("give row and search queries that pass validation", () => {
    const queries = mappingSetArb.chain(({ byPortal }) => fc.tuple(rowQueryArb(byPortal.ckan), searchQueryArb(byPortal.ckan)));
    fc.assert(
      fc.property(queries, ([row, search]) => {
        expect(validateRowQuery(row, at)).toEqual(row);
        expect(validateSearchQuery(search, at)).toEqual(search);
      }),
      RUNS,
    );
  });

  it("give adversarial text that is long, quoted, lengthened by NFKD, or empty once cleaned", () => {
    const sample = fc.sample(adversarialText, { numRuns: 2_000, seed: 42 });
    expect(sample.some((t) => [...t].length > 100)).toBe(true);
    expect(sample.some((t) => t.includes("'") && t.includes("\\"))).toBe(true);
    expect(sample.some((t) => /[%_;]/.test(t))).toBe(true);
    expect(sample.some((t) => t.normalize("NFKD").length > t.length)).toBe(true);
    expect(sample.some((t) => cleanSearchText(t) === "")).toBe(true);
    expect(fc.sample(equalsValue, { numRuns: 500, seed: 7 }).every((v) => [...v].length <= 200)).toBe(true);
  });
});
