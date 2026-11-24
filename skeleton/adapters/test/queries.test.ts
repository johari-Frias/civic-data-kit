import { parseMapping, requestedColumns, type Mapping } from "@civic-data-kit/core";
import { findRepoRoot, loadCity } from "@civic-data-kit/core/cities";
import { describe, expect, it } from "vitest";
import { placeColumns, rowQueryFor, searchQueryFor } from "../src/queries";
import { validateRowQuery, validateSearchQuery } from "../src/rows";

const root = findRepoRoot(import.meta.dirname);
const city = loadCity(root, "nyc");
if (!city.ok) throw new Error(`cities/nyc does not load: ${JSON.stringify(city.problems)}`);
const mappings = new Map<string, Mapping>(
  city.value.datasets.map((d) => {
    const parsed = parseMapping(d.mappingJson, d.mappingFile);
    if (!parsed.ok) throw new Error(`${d.mappingFile} is invalid`);
    return [d.datasetKey, parsed.value];
  }),
);
const mapping = (key: string): Mapping => mappings.get(key) as Mapping;
const at = { portal: "socrata" as const, endpoint: "https://data.cityofnewyork.us/resource/x.json" };

describe("placeColumns", () => {
  it("collects the identifier, address, locality, postcode, official IDs and trade name of a business", () => {
    expect(placeColumns(mapping("restaurant-inspections"))).toEqual(["bbl", "bin", "boro", "building", "camis", "dba", "street", "zipcode"]);
  });

  it("collects the place columns of the two housing datasets, without coordinates", () => {
    expect(placeColumns(mapping("housing-violations"))).toEqual(["bbl", "bin", "boro", "buildingid", "housenumber", "streetname", "zip"]);
    expect(placeColumns(mapping("housing-complaints"))).toEqual(["bbl", "bin", "borough", "building_id", "house_number", "post_code", "street_name"]);
  });
});

describe("rowQueryFor", () => {
  it("uses the requested columns and blocked fields, with the conditions and page size given", () => {
    const m = mapping("housing-violations");
    const query = rowQueryFor(m, [{ column: "buildingid", value: "376108" }], 2);
    expect(query).toEqual({ columns: requestedColumns(m), blockedFields: ["apartment", "novdescription"], where: [{ column: "buildingid", value: "376108" }], pageSize: 2 });
    expect(Object.hasOwn(rowQueryFor(m, []), "pageSize")).toBe(false);
  });

  it("gives queries that pass validation for every New York mapping", () => {
    for (const m of mappings.values()) expect(validateRowQuery(rowQueryFor(m, [{ column: m.place.idField, value: "1" }]), at).columns).toEqual(requestedColumns(m));
  });
});

describe("searchQueryFor", () => {
  it("sets the trade name only for a business mapping", () => {
    const restaurant = searchQueryFor(mapping("restaurant-inspections"), "joe's", 10);
    expect(restaurant).toEqual({
      text: "joe's",
      limit: 10,
      columns: ["bbl", "bin", "boro", "building", "camis", "dba", "street", "zipcode"],
      blockedFields: ["phone"],
      address: { join: ["building", "street"], separator: " " },
      tradeName: "dba",
    });
    const violations = searchQueryFor(mapping("housing-violations"), "413 central park", 5);
    expect(Object.hasOwn(violations, "tradeName")).toBe(false);
    expect(violations.address).toEqual({ join: ["housenumber", "streetname"], separator: " " });
  });

  it("gives queries that pass validation for every New York mapping", () => {
    for (const m of mappings.values()) expect(validateSearchQuery(searchQueryFor(m, "413", 50), at).columns).toEqual(placeColumns(m));
  });
});
