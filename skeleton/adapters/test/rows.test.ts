import { describe, expect, it } from "vitest";
import { PortalError } from "../src/errors";
import { allowedColumns, isPlainIdentifier, searchReferenceColumns, toRawRow, validateRowQuery, validateSearchQuery } from "../src/rows";

const at = { portal: "socrata" as const, endpoint: "https://data.example.org/resource/abcd-1234.json" };

function refusal(run: () => unknown): PortalError {
  try {
    run();
  } catch (error) {
    if (error instanceof PortalError) return error;
    throw error;
  }
  throw new Error("expected the query to be refused");
}

describe("toRawRow", () => {
  it("copies text, true or false and finite numbers, and leaves everything else out", () => {
    const record = { a: "x", b: true, c: false, d: 0, e: -1.5, f: null, g: undefined, h: { v: 1 }, i: [1], j: Number.NaN, k: Number.POSITIVE_INFINITY, l: "" };
    expect(toRawRow(record, ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"])).toEqual({ a: "x", b: true, c: false, d: 0, e: -1.5, l: "" });
  });

  it("walks the allowed list, never the record's keys, so the row identifier and other columns are gone", () => {
    const record = { ":id": "row-1", _id: 4, OBJECTID: 9, phone: "555-0100", camis: "41", extra: "x" };
    expect(Object.keys(toRawRow(record, ["camis", "missing"]))).toEqual(["camis"]);
  });

  it("reads only own properties", () => {
    const record = Object.create({ inherited: "x" }) as Record<string, unknown>;
    record.own = "y";
    expect(toRawRow(record, ["inherited", "own"])).toEqual({ own: "y" });
  });

  it("keeps a column named __proto__ as an ordinary key", () => {
    const record = JSON.parse('{"__proto__":"x","a":"y"}') as Record<string, unknown>;
    const row = toRawRow(record, ["__proto__", "a"]);
    expect(Object.hasOwn(row, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
  });

  it("allowedColumns drops blocked fields without regard to case", () => {
    expect(allowedColumns(["camis", "PHONE", "dba"], ["phone"])).toEqual(["camis", "dba"]);
  });
});

describe("isPlainIdentifier", () => {
  it("accepts letters, digits and underscores not starting with a digit", () => {
    for (const name of ["a", "_a", "camis", "OBJECTID", "property_owner_zip_code", "x1"]) expect(isPlainIdentifier(name), name).toBe(true);
  });
  it("refuses everything else", () => {
    for (const name of ["", "1a", ":id", ":@computed_region_f5dn_yrer", "a-b", "a b", "café", 'a"', "a;--"]) expect(isPlainIdentifier(name), name).toBe(false);
  });
});

describe("validateRowQuery", () => {
  const query = { columns: ["camis", "dba", "street"], blockedFields: ["phone"], where: [{ column: "camis", value: "41" }] };

  it("accepts a valid query", () => {
    expect(validateRowQuery(query, at)).toEqual(query);
    expect(validateRowQuery({ ...query, pageSize: 50_000 }, at).pageSize).toBe(50_000);
  });

  it("refuses a column named like Socrata's computed region columns, and names it (decision 14)", () => {
    const error = refusal(() => validateRowQuery({ ...query, columns: ["camis", ":@computed_region_f5dn_yrer"] }, at));
    expect(error.code).toBe("invalid-query");
    expect(error.columns).toEqual([":@computed_region_f5dn_yrer"]);
    expect(error.attempts).toBe(0);
    expect(error.message).toBe(
      'socrata https://data.example.org/resource/abcd-1234.json: invalid-query, column ":@computed_region_f5dn_yrer", columns[1] is not a plain identifier (letters, digits and underscores, not starting with a digit)',
    );
  });

  it("refuses a blocked field among the columns or the conditions, without regard to case", () => {
    expect(refusal(() => validateRowQuery({ ...query, columns: ["camis", "Phone"] }, at)).columns).toEqual(["Phone"]);
    const error = refusal(() => validateRowQuery({ ...query, columns: ["camis", "phone"], where: [{ column: "phone", value: "x" }] }, at));
    expect(error.columns).toEqual(["phone"]);
    expect(error.message).toContain("columns[1] is a blocked field");
    expect(error.message).toContain("where[0].column is a blocked field");
  });

  it("refuses a condition on a column the query does not return", () => {
    const error = refusal(() => validateRowQuery({ ...query, where: [{ column: "boro", value: "x" }] }, at));
    expect(error.columns).toEqual(["boro"]);
    expect(error.message).toContain("where[0].column is not one of the query's columns");
  });

  it("refuses a value of more than 200 characters or with a control character, without repeating it", () => {
    const long = `SECRET${"x".repeat(195)}`;
    const tooLong = refusal(() => validateRowQuery({ ...query, where: [{ column: "camis", value: long }] }, at));
    expect(tooLong.message).toContain("where[0].value must have at most 200 characters");
    expect(tooLong.message).not.toContain("SECRET");
    expect(tooLong.columns).toBeUndefined();
    expect(validateRowQuery({ ...query, where: [{ column: "camis", value: "é".repeat(200) }] }, at).where[0]?.value).toHaveLength(200);
    for (const value of ["a\nb", "a\u0000", "a\u007F", "\tSECRET"]) {
      const error = refusal(() => validateRowQuery({ ...query, where: [{ column: "camis", value }] }, at));
      expect(error.message).toContain("where[0].value must not hold control characters");
      expect(error.message).not.toContain("SECRET");
    }
  });

  it("refuses a page size outside 1 to 50 000", () => {
    for (const pageSize of [0, 50_001, 1.5]) expect(refusal(() => validateRowQuery({ ...query, pageSize }, at)).message).toContain("pageSize");
  });

  it("refuses no columns, a repeated column and an unknown key", () => {
    expect(refusal(() => validateRowQuery({ ...query, columns: [] }, at)).message).toContain("columns must name at least one column");
    expect(refusal(() => validateRowQuery({ ...query, columns: ["camis", "camis"] }, at)).message).toContain("columns must not name a column twice");
    expect(refusal(() => validateRowQuery({ ...query, q: "x" }, at)).message).toContain("q");
  });
});

describe("validateSearchQuery", () => {
  const search = {
    text: "413 CENTRAL PARK",
    limit: 10,
    columns: ["bbl", "bin", "boro", "building", "camis", "dba", "street", "zipcode"],
    blockedFields: ["phone"],
    address: { join: ["building", "street"], separator: " " },
    tradeName: "dba",
  };

  it("accepts a valid query", () => {
    expect(validateSearchQuery(search, at)).toEqual(search);
  });

  it("refuses a limit outside 1 to 50", () => {
    for (const limit of [0, 51, 2.5]) expect(refusal(() => validateSearchQuery({ ...search, limit }, at)).message).toContain("limit");
  });

  it("refuses a reference to a blocked field or to a column the query does not return", () => {
    const blocked = refusal(() => validateSearchQuery({ ...search, tradeName: "PHONE" }, at));
    expect(blocked.columns).toEqual(["PHONE"]);
    expect(blocked.message).toContain("tradeName names a blocked field");
    const outside = refusal(() => validateSearchQuery({ ...search, address: "house" }, at));
    expect(outside.columns).toEqual(["house"]);
    expect(outside.message).toContain("address names a column that is not one of the query's columns");
  });

  it("refuses a reference column that is not a plain identifier, and names it", () => {
    const error = refusal(() => validateSearchQuery({ ...search, address: { join: ["building", "street name"], separator: " " } }, at));
    expect(error.columns).toEqual(["street name"]);
  });

  it("never places the search text in a message", () => {
    const error = refusal(() => validateSearchQuery({ ...search, text: "SECRET TEXT", limit: 0 }, at));
    expect(error.message).not.toContain("SECRET");
  });

  it("lists the reference columns once each", () => {
    expect(searchReferenceColumns({ address: { first: ["a", "b"] }, tradeName: { join: ["b", "c"], separator: " " } })).toEqual(["a", "b", "c"]);
  });
});
