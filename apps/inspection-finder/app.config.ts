import type { AppConfig } from "@civic-data-kit/ui";

/**
 * Inspection Finder's configuration (inspection-finder design.md "Configuration"). Every feature switch is off for the
 * deadline run (docs/decisions/013). The report lists the parts that exist; each further part joins in the task that
 * builds it. The two Amplify addresses are public (docs/decisions/014).
 */
const config: AppConfig = {
  app: "inspection-finder",
  siteUrl: "https://main.d2hc4syzeeboag.amplifyapp.com",
  otherAppUrl: "https://main.d1fslx9m5womam.amplifyapp.com",
  switches: { warehouse: false, "ai.explain": false, "ai.ask": false, map: false, comparison: false, "lang.es": false },
  services: {},
  report: { parts: ["address", "latest-inspection", "summary", "serious", "timeline-history", "records", "sources"] },
  search: { placeKind: "business" },
};

export default config;
