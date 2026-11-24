import { describe, expect, it } from "vitest";
import { checkColumns, parseMapping, requestedColumns, type Column } from "../src/mapping";

const base = {
  schemaVersion: 1,
  city: "testcity",
  datasetKey: "things",
  kind: "violation",
  app: "lease-check",
  placeKind: "building",
  source: { portal: "socrata", domain: "data.example.org", id: "abcd-1234", landingUrl: "https://data.example.org/d/abcd-1234" },
  place: { idScheme: "pid", idField: "c_pid", officialIds: { bin: "c_bin" } },
  fields: {
    sourceId: "c_id",
    eventDate: "c_date",
    description: { first: ["c_desc", "c_desc2"] },
    address: { join: ["c_num", "c_street"], separator: " " },
    status: "c_status",
  },
  status: { open: ["Open"], closed: ["Close"], default: "other" },
  severity: { rule: "map", field: "c_sev", map: { A: "low", C: "high" } },
  blockedFields: ["c_owner"],
  recordUrlTemplate: "https://example.org/b/{c_pid}",
  firstYear: 2000,
  freshness: { expectedUpdate: "daily", staleAfterDays: 7 },
};

const problems = (json: unknown): Array<{ path: string; message: string }> => {
  const result = parseMapping(json);
  return result.ok ? [] : result.problems;
};

describe("parseMapping", () => {
  it("accepts a valid mapping", () => {
    expect(problems(base)).toEqual([]);
  });

  it("rejects unknown keys", () => {
    expect(problems({ ...base, extra: 1 }).length).toBeGreaterThan(0);
  });

  it("rejects a status value in two lists and names it", () => {
    const found = problems({ ...base, status: { open: ["Open"], closed: [" open "], default: "other" } });
    expect(found[0]?.message).toContain('" open "');
  });

  it("rejects severity keys that are the same value", () => {
    const found = problems({ ...base, severity: { rule: "map", field: "c_sev", map: { a: "low", A: "high" } } });
    expect(found[0]?.path).toBe("severity.map");
  });

  it("rejects a template that is not an https URL once filled", () => {
    expect(problems({ ...base, recordUrlTemplate: "http://example.org/{c_pid}" })[0]?.path).toBe("recordUrlTemplate");
    expect(problems({ ...base, recordUrlTemplate: "{c_pid}" })[0]?.path).toBe("recordUrlTemplate");
  });

  it("rejects tradeName on a building and unitCount on a business", () => {
    expect(problems({ ...base, fields: { ...base.fields, tradeName: "c_trade" } })[0]?.path).toBe("fields.tradeName");
    expect(problems({ ...base, placeKind: "business", fields: { ...base.fields, unitCount: "c_units" } })[0]?.path).toBe("fields.unitCount");
  });

  it("rejects a blocked field anywhere and names the field", () => {
    expect(problems({ ...base, fields: { ...base.fields, category: "c_owner" } })[0]).toMatchObject({ path: "fields.category" });
    expect(problems({ ...base, place: { idScheme: "pid", idField: "c_owner" } })[0]).toMatchObject({ path: "place.idField" });
    expect(problems({ ...base, recordUrlTemplate: "https://x.org/{c_owner}" })[0]?.message).toContain("c_owner");
    expect(problems({ ...base, fields: { ...base.fields, address: { join: ["c_num", "c_owner"], separator: " " } } })[0]).toMatchObject({
      path: "fields.address.join[1]",
    });
  });

  it("needs a category when it maps no description (C15)", () => {
    const { description: _omit, ...withoutDescription } = base.fields;
    expect(problems({ ...base, fields: withoutDescription })[0]).toMatchObject({ path: "fields.description" });
    expect(problems({ ...base, fields: { ...withoutDescription, category: "c_cat" } })).toEqual([]);
  });

  it("keeps addr for address-based IDs", () => {
    expect(problems({ ...base, place: { idScheme: "addr", idField: "c_pid" } })[0]?.path).toBe("place.idScheme");
  });

  it("needs at least two columns in a join", () => {
    expect(problems({ ...base, fields: { ...base.fields, description: { join: ["c_desc"], separator: "" } } }).length).toBeGreaterThan(0);
  });
});

describe("requestedColumns and checkColumns", () => {
  const parsed = parseMapping(base);
  if (!parsed.ok) throw new Error("base mapping must be valid");
  const m = parsed.value;

  it("lists every referenced column once, sorted", () => {
    expect(requestedColumns(m)).toEqual(["c_bin", "c_date", "c_desc", "c_desc2", "c_id", "c_num", "c_pid", "c_sev", "c_status", "c_street"]);
  });

  it("names every missing column, including blocked and reviewed ones", () => {
    const columns: Column[] = ["c_bin", "c_date", "c_desc", "c_id", "c_num", "c_pid", "c_sev", "c_status", "c_street"].map((fieldName) => ({
      fieldName,
      name: fieldName,
      dataTypeName: "text",
    }));
    const found = checkColumns(m, columns);
    expect(found.map((p) => p.message)).toEqual([
      'column "c_desc2" is not in the dataset\'s column list',
      'column "c_owner" is not in the dataset\'s column list',
    ]);
    expect(found.map((p) => p.path)).toEqual(["fields.description.first[1]", "blockedFields[0]"]);
  });
});
