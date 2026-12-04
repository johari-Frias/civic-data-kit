/**
 * The invented data of stories/data.ts is valid, matches the real summary code, and holds nothing from the reference
 * screens or any person.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CivicRecordSchema, GlossarySchema, PlaceSchema, SummarySchema, summarise } from "@civic-data-kit/core";
import { describe, expect, it } from "vitest";
import {
  LOADED_AT,
  appText,
  buildingPlace,
  buildingRecords,
  buildingSummary,
  businessPlace,
  businessRecords,
  glossary,
} from "../stories/data";

describe("stories/data.ts", () => {
  it("has places, records and glossary entries that pass the core schemas", () => {
    for (const p of [buildingPlace, businessPlace]) expect(PlaceSchema.safeParse(p).success, p.placeId).toBe(true);
    for (const r of [...buildingRecords, ...businessRecords]) expect(CivicRecordSchema.safeParse(r).success, r.id).toBe(true);
    expect(GlossarySchema.safeParse({ city: "testcity", entries: glossary }).success).toBe(true);
  });

  it("has unique record IDs, and records that belong to their place", () => {
    const all = [...buildingRecords, ...businessRecords];
    expect(new Set(all.map((r) => r.id)).size).toBe(all.length);
    for (const r of buildingRecords) expect(r.placeId).toBe(buildingPlace.placeId);
    for (const r of businessRecords) expect(r.placeId).toBe(businessPlace.placeId);
  });

  it("has a hand-built summary equal to the real summary of the same records", () => {
    const real = summarise(buildingPlace.placeId, buildingRecords, { dataLoadedAt: LOADED_AT, stale: false });
    expect(SummarySchema.safeParse(buildingSummary).success).toBe(true);
    expect(buildingSummary).toEqual(real);
  });

  it("has one reviewed and one unreviewed glossary entry, so DS14 has both cases", () => {
    expect(glossary.map((g) => g.reviewed)).toEqual([true, false]);
  });

  it("has the same text keys in English and Spanish, and no English text in the Spanish values", () => {
    expect(Object.keys(appText.es).sort()).toEqual(Object.keys(appText.en).sort());
    for (const key of Object.keys(appText.en) as Array<keyof typeof appText.en>) {
      if (key === "appName") continue;
      expect(appText.es[key], key).not.toBe(appText.en[key]);
    }
  });

  it("holds none of the reference screens' invented content", () => {
    const text = readFileSync(join(import.meta.dirname, "..", "stories", "data.ts"), "utf8");
    // The invented content of the reference screens, and the wording and identifier schemes of the real New York datasets.
    // Real wording belongs only in the fixtures under cities/.
    const banned = [
      "123 Sample", "Sample data", "Chicago", "Heat not maintained", "Hot water not provided", "handrail",
      "Is the heat and hot water back on", "2026-10-14", "2026-09-30", "2026-08-08",
      "HEAT / HOT WATER", "PLUMBING / LEAK", "EMERGENCY", "Critical", "Not Applicable",
      "Violations were cited", "No violations were recorded", "hpd-building", "camis",
    ];
    for (const word of banned) expect(text, word).not.toContain(word);
  });
});
