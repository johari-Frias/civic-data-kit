import { describe, expect, it } from "vitest";
import type { PlanNode } from "../src/search";
import { parseArcgisEquals, parseArcgisPlan, parseCkanSql, parseSoqlEquals, parseSoqlPlan, type Parsed } from "./dialects";

const value = <T>(parsed: Parsed<T>): T => {
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
};
const error = <T>(parsed: Parsed<T>): string => {
  if (parsed.ok) throw new Error(`expected an error, got ${JSON.stringify(parsed.value)}`);
  return parsed.error;
};

const types = { housenumber: "text", streetname: "text", buildingid: "number", dba: "text", d: "calendar_date" };
const q = (v: string): string => `'${v.replaceAll("'", "''")}'`;

/** The renderings of the design's table, written here independently of the adapters. */
const render = {
  socrata(node: PlanNode): string {
    if (node.op === "and" || node.op === "or") return `(${node.nodes.map((n) => render.socrata(n)).join(node.op === "and" ? " AND " : " OR ")})`;
    if (node.op === "prefix") return `starts_with(upper(${node.column}), ${q(node.value)})`;
    return types[node.column as keyof typeof types] === "number" ? `${node.column} = ${q(node.value)}` : `upper(${node.column}) = ${q(node.value)}`;
  },
  ckan(node: PlanNode): string {
    if (node.op === "and" || node.op === "or") return `(${node.nodes.map((n) => render.ckan(n)).join(node.op === "and" ? " AND " : " OR ")})`;
    if (node.op === "prefix") return `upper("${node.column}") LIKE ${q(`${node.value}%`)}`;
    return types[node.column as keyof typeof types] === "number" ? `"${node.column}" = ${node.value}` : `upper("${node.column}") = ${q(node.value)}`;
  },
  arcgis(node: PlanNode): string {
    if (node.op === "and" || node.op === "or") return `(${node.nodes.map((n) => render.arcgis(n)).join(node.op === "and" ? " AND " : " OR ")})`;
    if (node.op === "prefix") return `UPPER(${node.column}) LIKE ${q(`${node.value}%`)}`;
    return types[node.column as keyof typeof types] === "number" ? `${node.column} = ${node.value}` : `UPPER(${node.column}) = ${q(node.value)}`;
  },
};

const plans: PlanNode[] = [
  { op: "eq", column: "housenumber", value: "413" },
  { op: "eq", column: "buildingid", value: "376108" },
  { op: "prefix", column: "streetname", value: "CENTRAL PARK" },
  { op: "and", nodes: [{ op: "eq", column: "housenumber", value: "413" }, { op: "prefix", column: "streetname", value: "O'HARA'S" }] },
  {
    op: "or",
    nodes: [
      { op: "and", nodes: [{ op: "eq", column: "buildingid", value: "1" }, { op: "prefix", column: "streetname", value: "A & B / C-D" }] },
      { op: "prefix", column: "dba", value: "JOE'S" },
      { op: "prefix", column: "housenumber", value: "''" },
    ],
  },
];

describe("round trips through the design's renderings", () => {
  it.each(plans.map((p, i) => [i, p] as const))("plan %i parses back in all three dialects", (_i, plan) => {
    expect(value(parseSoqlPlan(render.socrata(plan), types))).toEqual(plan);
    expect(value(parseArcgisPlan(render.arcgis(plan), types))).toEqual(plan);
    const sql = `SELECT DISTINCT "dba", "streetname" FROM "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0" WHERE ${render.ckan(plan)} ORDER BY "dba", "streetname" LIMIT 10`;
    expect(value(parseCkanSql(sql, types))).toEqual({
      columns: ["dba", "streetname"],
      resourceId: "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0",
      plan,
      orderBy: ["dba", "streetname"],
      limit: 10,
    });
  });
});

describe("Socrata $where", () => {
  it("reads row conditions joined with AND, decoding doubled quotes and keeping backslashes", () => {
    expect(value(parseSoqlEquals("camis = '41'"))).toEqual([{ column: "camis", value: "41" }]);
    expect(value(parseSoqlEquals(`a = 'JOE''S' AND b = 'x \\' AND c = 'a AND b = ''z'''`))).toEqual([
      { column: "a", value: "JOE'S" },
      { column: "b", value: "x \\" },
      { column: "c", value: "a AND b = 'z'" },
    ]);
  });

  it("refuses an undoubled quote, an unterminated literal, an unquoted value and trailing text", () => {
    expect(error(parseSoqlEquals("a = 'it's'"))).toMatch(/unexpected text/);
    expect(error(parseSoqlEquals("a = 'open"))).toMatch(/unterminated/);
    expect(error(parseSoqlEquals("a = 41"))).toMatch(/expected "'"/);
    expect(error(parseSoqlEquals("a = '1' OR 1=1"))).toMatch(/unexpected text/);
    expect(error(parseSoqlEquals(":id = '1'"))).toMatch(/plain identifier/);
  });

  it("refuses plan literals outside the cleaned alphabet and number comparisons that are not whole numbers", () => {
    expect(error(parseSoqlPlan("upper(dba) = 'joe'"))).toMatch(/alphabet/);
    expect(error(parseSoqlPlan("starts_with(upper(dba), 'A%')"))).toMatch(/alphabet/);
    expect(error(parseSoqlPlan("buildingid = '37-12'"))).toMatch(/whole number/);
    expect(error(parseSoqlPlan("buildingid = '1234567890123456'"))).toMatch(/whole number/);
  });

  it("refuses an and or or with one child, mixed operators, and a form that does not suit the column type", () => {
    expect(error(parseSoqlPlan("(upper(dba) = 'A')"))).toMatch(/AND or OR/);
    expect(error(parseSoqlPlan("(upper(dba) = 'A' AND upper(dba) = 'B' OR upper(dba) = 'C')"))).toMatch(/expected "\)"/);
    expect(error(parseSoqlPlan("upper(buildingid) = '1'", types))).toMatch(/is number, not text/);
    expect(error(parseSoqlPlan("housenumber = '1'", types))).toMatch(/is text, not number/);
    expect(error(parseSoqlPlan("starts_with(upper(d), 'A')", types))).toMatch(/calendar_date/);
    expect(error(parseSoqlPlan("upper(nope) = 'A'", types))).toMatch(/not in the table/);
  });
});

describe("CKAN SQL", () => {
  const statement = (where: string) => `SELECT DISTINCT "dba" FROM "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0" WHERE ${where} ORDER BY "dba" LIMIT 5`;

  it("treats a backslash before a quote as an error, as CKAN does (V31)", () => {
    expect(error(parseCkanSql(statement("upper(\"dba\") = 'A\\'")))).toMatch(/backslash before a quote/);
    expect(error(parseCkanSql(statement("upper(\"dba\") LIKE 'A\\'")))).toMatch(/backslash before a quote/);
  });

  it("refuses wildcards before the end of a LIKE pattern and a pattern without the final %", () => {
    expect(error(parseCkanSql(statement(`upper("dba") LIKE 'A%B%'`)))).toMatch(/wildcard/);
    expect(error(parseCkanSql(statement(`upper("dba") LIKE 'A_%'`)))).toMatch(/wildcard/);
    expect(error(parseCkanSql(statement(`upper("dba") LIKE 'AB'`)))).toMatch(/does not end in %/);
  });

  it("needs quoted identifiers, a resource ID, and nothing after the limit", () => {
    expect(error(parseCkanSql(`SELECT DISTINCT dba FROM "0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0" WHERE upper("dba") = 'A' ORDER BY "dba" LIMIT 5`))).toMatch(/expected "\\""/);
    expect(error(parseCkanSql(`SELECT DISTINCT "dba" FROM "things" WHERE upper("dba") = 'A' ORDER BY "dba" LIMIT 5`))).toMatch(/resource ID/);
    expect(error(parseCkanSql(`${statement(`upper("dba") = 'A'`)}; DROP TABLE x`))).toMatch(/unexpected text/);
    expect(error(parseCkanSql(statement(`"buildingid" = '1'`)))).toMatch(/whole number/);
  });
});

describe("ArcGIS where", () => {
  it("reads 1=1 as no conditions, and quoted and bare values", () => {
    expect(value(parseArcgisEquals("1=1"))).toEqual([]);
    expect(value(parseArcgisEquals(`parcel_id = '22 0''1\\' AND ticket = 12 AND fine = -1.5`))).toEqual([
      { column: "parcel_id", value: "22 0'1\\", quoted: true },
      { column: "ticket", value: "12", quoted: false },
      { column: "fine", value: "-1.5", quoted: false },
    ]);
  });

  it("refuses other text", () => {
    expect(error(parseArcgisEquals("1 = 1"))).toBeDefined();
    expect(error(parseArcgisEquals("a = 12abc"))).toMatch(/unexpected text/);
    expect(error(parseArcgisEquals("a = x"))).toMatch(/string literal or a number/);
  });

  it("uses upper-case UPPER and LIKE, as the adapter writes them", () => {
    expect(error(parseArcgisPlan("upper(dba) = 'A'"))).toMatch(/expected " = "/);
    expect(value(parseArcgisPlan("UPPER(dba) LIKE 'A%'"))).toEqual({ op: "prefix", column: "dba", value: "A" });
  });
});
