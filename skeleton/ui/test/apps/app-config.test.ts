/**
 * lease-check task 1.2 and inspection-finder task 1.2 (requirements 2.1 to 2.3 of each app spec): each app's
 * configuration passes `AppConfigSchema` with every switch off and the deadline parts, and its English wording has
 * every text those parts show. The tests live here because app folders hold only configuration, routes and wording
 * (kit-ui decision 2).
 */
import { describe, expect, it } from "vitest";
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { checkAppWording } from "../../src/screens/app-messages";
import { AppConfigSchema, FEATURE_SWITCHES } from "../../src/screens/config";

const apps = [
  { name: "lease-check", config: leaseConfig, en: leaseEn, parts: ["address", "summary", "timeline-years", "open-records", "records", "questions", "sources"], placeKind: "building", site: "https://main.d1fslx9m5womam.amplifyapp.com", other: "https://main.d2hc4syzeeboag.amplifyapp.com" },
  { name: "inspection-finder", config: inspectionConfig, en: inspectionEn, parts: ["address", "latest-inspection", "summary", "serious", "timeline-history", "records", "sources"], placeKind: "business", site: "https://main.d2hc4syzeeboag.amplifyapp.com", other: "https://main.d1fslx9m5womam.amplifyapp.com" },
] as const;

describe.each(apps)("$name app.config.ts", ({ name, config, en, parts, placeKind, site, other }) => {
  it("passes AppConfigSchema", () => {
    const parsed = AppConfigSchema.safeParse(config);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
  });
  it("is the app, with its public address and the other app's", () => {
    expect(config.app).toBe(name);
    expect(config.siteUrl).toBe(site);
    expect(config.otherAppUrl).toBe(other);
    expect(config.search.placeKind).toBe(placeKind);
  });
  it("has every switch off and no service (decision 013)", () => {
    for (const s of FEATURE_SWITCHES) expect(config.switches[s], s).toBe(false);
    expect(config.services).toEqual({});
  });
  it("lists the deadline parts of the report, in order", () => {
    expect(config.report.parts).toEqual(parts);
  });
  it("has English wording for every text its parts show", () => {
    expect(checkAppWording(config, en)).toBe(en);
  });
});
