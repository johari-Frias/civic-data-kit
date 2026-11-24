import { describe, expect, it } from "vitest";
import { buildSearchPlan, cleanSearchText, evaluatePlan, missingSearchColumns, type PlanNode } from "../src/search";
import type { SearchQuery } from "../src/types";

/** The New York housing violations address (`cities/nyc/housing-violations.mapping.json`). */
const violations = { address: { join: ["housenumber", "streetname"], separator: " " } };
/** The New York restaurant address and trade name (`cities/nyc/restaurant-inspections.mapping.json`). */
const restaurants = { address: { join: ["building", "street"], separator: " " }, tradeName: "dba" };

const TEXT = { housenumber: "text", streetname: "text", building: "text", street: "text", dba: "text", addr: "text", a1: "text", a2: "text", n: "number", d: "calendar_date" };

const query = (text: string, refs: Pick<SearchQuery, "address" | "tradeName">): SearchQuery => ({
  text,
  limit: 10,
  columns: ["x"],
  blockedFields: [],
  ...refs,
});
const plan = (text: string, refs: Pick<SearchQuery, "address" | "tradeName">, types: Record<string, string> = TEXT): PlanNode | undefined =>
  buildSearchPlan(query(text, refs), types);

describe("cleanSearchText", () => {
  it("removes accents, upper-cases, replaces other characters with spaces and collapses spaces", () => {
    expect(cleanSearchText("  Café   Façade\t& Co. ")).toBe("CAFE FACADE & CO");
    expect(cleanSearchText("37-12 82nd St / Apt")).toBe("37-12 82ND ST / APT");
  });

  it("keeps apostrophes", () => {
    expect(cleanSearchText("O'Hara's")).toBe("O'HARA'S");
  });

  it("keeps no %, _, backslash, quote marks or SQL punctuation", () => {
    expect(cleanSearchText(`100% \\ _ ' OR 1=1 -- ; /* "x" */ (y)`)).toBe("100 ' OR 1 1 -- / X / Y");
  });

  it("keeps the first 100 characters of a 101-character input", () => {
    const text = `${"A".repeat(100)}B`;
    expect(cleanSearchText(text)).toBe("A".repeat(100));
  });

  it("counts code points, not UTF-16 units, and stays at 100 characters when decomposition lengthens the text", () => {
    expect(cleanSearchText(`${"😀".repeat(99)}AB`)).toBe("A");
    expect(cleanSearchText("㎞".repeat(100))).toBe("KM".repeat(50));
    expect(cleanSearchText("ß".repeat(100))).toHaveLength(100);
  });

  it("gives empty text for input with nothing to keep", () => {
    for (const text of ["", "   ", "!!!", "😀", "\u0301", "中文"]) expect(cleanSearchText(text), text).toBe("");
  });
});

describe("buildSearchPlan", () => {
  it("a New York join with a house number: exact number and street prefix", () => {
    expect(plan("413 Central Park West", violations)).toEqual({
      op: "and",
      nodes: [
        { op: "eq", column: "housenumber", value: "413" },
        { op: "prefix", column: "streetname", value: "CENTRAL PARK WEST" },
      ],
    });
  });

  it("a street name alone: a prefix on the street column", () => {
    expect(plan("central park", violations)).toEqual({ op: "prefix", column: "streetname", value: "CENTRAL PARK" });
  });

  it("a house number alone: the exact number", () => {
    expect(plan("413", violations)).toEqual({ op: "eq", column: "housenumber", value: "413" });
  });

  it("a house number with letters or a hyphen still counts as a number word on a text column", () => {
    expect(plan("37-12 82 St", violations)).toEqual({
      op: "and",
      nodes: [
        { op: "eq", column: "housenumber", value: "37-12" },
        { op: "prefix", column: "streetname", value: "82 ST" },
      ],
    });
  });

  it("a single address column: a prefix on the whole text", () => {
    expect(plan("413 Central", { address: "addr" })).toEqual({ op: "prefix", column: "addr", value: "413 CENTRAL" });
  });

  it("a first-of list: a prefix on any of its columns", () => {
    expect(plan("Main", { address: { first: ["a1", "a2"] } })).toEqual({
      op: "or",
      nodes: [
        { op: "prefix", column: "a1", value: "MAIN" },
        { op: "prefix", column: "a2", value: "MAIN" },
      ],
    });
  });

  it("a business: the address branch or a trade-name prefix", () => {
    expect(plan("Joe's Pizza", restaurants)).toEqual({
      op: "or",
      nodes: [
        { op: "prefix", column: "street", value: "JOE'S PIZZA" },
        { op: "prefix", column: "dba", value: "JOE'S PIZZA" },
      ],
    });
    expect(plan("Joe's", { tradeName: "dba" })).toEqual({ op: "prefix", column: "dba", value: "JOE'S" });
    expect(plan("Joe", { tradeName: { join: ["a1", "a2"], separator: " " } })).toEqual({
      op: "or",
      nodes: [
        { op: "prefix", column: "a1", value: "JOE" },
        { op: "prefix", column: "a2", value: "JOE" },
      ],
    });
  });

  it("a number first column with a whole-number word compares numbers", () => {
    const types = { ...TEXT, housenumber: "number" };
    expect(plan("413 central", violations, types)).toEqual({
      op: "and",
      nodes: [
        { op: "eq", column: "housenumber", value: "413" },
        { op: "prefix", column: "streetname", value: "CENTRAL" },
      ],
    });
  });

  it("a number first column without a whole-number word cannot hold, so the and fails", () => {
    const types = { ...TEXT, housenumber: "number" };
    expect(plan("37-12 82 St", violations, types)).toBeUndefined();
    expect(plan("1234567890123456 Main", violations, types)).toBeUndefined();
    expect(plan("37-12 82 St", { ...violations, tradeName: "dba" }, types)).toEqual({ op: "prefix", column: "dba", value: "37-12 82 ST" });
  });

  it("applies prefix only to text columns, and eq only to text and number columns", () => {
    expect(plan("Main", { address: "n" })).toBeUndefined();
    expect(plan("Main", { address: { first: ["a1", "d"] } })).toEqual({ op: "prefix", column: "a1", value: "MAIN" });
    expect(plan("2020", { address: { join: ["d", "a1"], separator: " " } })).toBeUndefined();
  });

  it("makes no request for text that cleans to nothing, or with no reference", () => {
    expect(plan("!!! ***", violations)).toBeUndefined();
    expect(plan("413", {})).toBeUndefined();
  });

  it("refuses to build when a reference column has no type, and lists the missing columns", () => {
    expect(missingSearchColumns({ ...violations, tradeName: "dba" }, { housenumber: "text" })).toEqual(["streetname", "dba"]);
    expect(() => plan("413", violations, { housenumber: "text" })).toThrow(/streetname/);
  });
});

describe("evaluatePlan", () => {
  const types = { housenumber: "text", streetname: "text", n: "number", d: "calendar_date" };

  it("compares upper-cased trimmed text for eq and prefix", () => {
    const node = plan("413 central park", violations) as PlanNode;
    expect(evaluatePlan(node, { housenumber: " 413", streetname: "Central Park West" }, types)).toBe(true);
    expect(evaluatePlan(node, { housenumber: "4130", streetname: "CENTRAL PARK WEST" }, types)).toBe(false);
    expect(evaluatePlan(node, { housenumber: "413", streetname: "WEST CENTRAL PARK" }, types)).toBe(false);
    expect(evaluatePlan(node, { streetname: "CENTRAL PARK" }, types)).toBe(false);
  });

  it("compares numbers on number columns", () => {
    expect(evaluatePlan({ op: "eq", column: "n", value: "413" }, { n: "0413" }, types)).toBe(true);
    expect(evaluatePlan({ op: "eq", column: "n", value: "413" }, { n: 413 }, types)).toBe(true);
    expect(evaluatePlan({ op: "eq", column: "n", value: "413" }, { n: "413.5" }, types)).toBe(false);
    expect(evaluatePlan({ op: "eq", column: "n", value: "4-13" }, { n: "413" }, types)).toBe(false);
  });

  it("never matches a prefix on a column that is not text, or eq on another type", () => {
    expect(evaluatePlan({ op: "prefix", column: "n", value: "4" }, { n: "413" }, types)).toBe(false);
    expect(evaluatePlan({ op: "eq", column: "d", value: "2020" }, { d: "2020" }, types)).toBe(false);
  });

  it("combines and and or", () => {
    const either: PlanNode = { op: "or", nodes: [{ op: "eq", column: "housenumber", value: "1" }, { op: "eq", column: "housenumber", value: "2" }] };
    expect(evaluatePlan(either, { housenumber: "2" }, types)).toBe(true);
    expect(evaluatePlan({ op: "and", nodes: [either, { op: "prefix", column: "streetname", value: "X" }] }, { housenumber: "2", streetname: "Y" }, types)).toBe(false);
  });
});
