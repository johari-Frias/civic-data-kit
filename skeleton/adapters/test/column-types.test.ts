import { describe, expect, it } from "vitest";
import { arcgisType, ckanType, socrataType } from "../src/column-types";

describe("column types (C21)", () => {
  it("text", () => {
    expect(socrataType("text")).toBe("text");
    expect(ckanType("text")).toBe("text");
    expect(arcgisType("esriFieldTypeString")).toBe("text");
  });

  it("number", () => {
    expect(socrataType("number")).toBe("number");
    for (const t of ["int", "int4", "int8", "float", "float8", "numeric"]) expect(ckanType(t), t).toBe("number");
    for (const t of ["esriFieldTypeInteger", "esriFieldTypeBigInteger", "esriFieldTypeDouble", "esriFieldTypeOID"]) expect(arcgisType(t), t).toBe("number");
  });

  it("calendar_date", () => {
    expect(socrataType("calendar_date")).toBe("calendar_date");
    for (const t of ["date", "timestamp"]) expect(ckanType(t), t).toBe("calendar_date");
    for (const t of ["esriFieldTypeDate", "esriFieldTypeDateOnly", "esriFieldTypeTimestampOffset"]) expect(arcgisType(t), t).toBe("calendar_date");
  });

  it("checkbox", () => {
    expect(socrataType("checkbox")).toBe("checkbox");
    expect(ckanType("bool")).toBe("checkbox");
  });

  it("anything else keeps its portal name, with a prefix for CKAN and ArcGIS", () => {
    expect(socrataType("point")).toBe("point");
    expect(ckanType("json")).toBe("ckan:json");
    expect(ckanType("Text")).toBe("ckan:Text");
    expect(arcgisType("esriFieldTypeTimeOnly")).toBe("arcgis:esriFieldTypeTimeOnly");
    expect(arcgisType("esriFieldTypeSmallInteger")).toBe("arcgis:esriFieldTypeSmallInteger");
  });
});
