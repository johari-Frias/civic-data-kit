import { describe, expect, it } from "vitest";
import { parseCity } from "../src/city";
import { findEntry, parseGlossary, reviewedEntries } from "../src/glossary";

const city = {
  key: "testcity",
  name: "Test City",
  region: "NY",
  timezone: "America/New_York",
  mapCentre: { lat: 40.7, lon: -73.9, zoom: 10 },
  apps: ["lease-check"],
  terms: { url: "https://example.org/terms", disclaimer: "As is." },
};

describe("parseCity", () => {
  it("accepts a valid city", () => {
    expect(parseCity(city).ok).toBe(true);
  });

  it("rejects an unknown timezone and names the field", () => {
    const result = parseCity({ ...city, timezone: "America/Atlantis" }, "cities/testcity/city.json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems).toEqual([expect.objectContaining({ file: "cities/testcity/city.json", path: "timezone" })]);
  });

  it("rejects a repeated app and a non-https terms URL", () => {
    const result = parseCity({ ...city, apps: ["lease-check", "lease-check"], terms: { url: "http://x.org", disclaimer: "x" } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((p) => p.path).sort()).toEqual(["apps", "terms.url"]);
  });
});

const entry = {
  datasetKey: "things",
  category: "A1",
  plain: { en: "Plain.", es: "Sencillo." },
  sourceText: "OFFICIAL",
  reviewedBy: "",
  reviewed: false,
};

describe("parseGlossary", () => {
  it("requires reviewedBy when an entry is reviewed", () => {
    const result = parseGlossary({ city: "testcity", entries: [{ ...entry, reviewed: true }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]?.path).toBe("entries[0].reviewedBy");
  });

  it("rejects a repeated dataset and category and names the entry", () => {
    const result = parseGlossary({ city: "testcity", entries: [entry, { ...entry }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toMatchObject({ path: "entries[1]" });
  });

  it("hides unreviewed entries unless asked", () => {
    const parsed = parseGlossary({
      city: "testcity",
      entries: [entry, { ...entry, category: "B2", reviewed: true, reviewedBy: "Tenant organiser" }],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(reviewedEntries(parsed.value).map((e) => e.category)).toEqual(["B2"]);
    expect(findEntry(parsed.value, "things", "A1")).toBeUndefined();
    expect(findEntry(parsed.value, "things", "A1", { includeUnreviewed: true })?.category).toBe("A1");
  });
});
