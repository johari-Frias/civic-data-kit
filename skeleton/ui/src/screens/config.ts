/**
 * App configuration (kit-ui design.md "App configuration"): one object in each app's `app.config.ts`, checked when the
 * page is built. `isOn` is the only way a screen reads a feature switch.
 */
import { AppSchema, isHttpsUrl, type App } from "@civic-data-kit/core";
import { z } from "zod";

export const FEATURE_SWITCHES = ["warehouse", "ai.explain", "ai.ask", "map", "comparison", "lang.es"] as const;
export type FeatureSwitch = (typeof FEATURE_SWITCHES)[number];

export const REPORT_PARTS = [
  "address",
  "summary",
  "ai",
  "ask",
  "timeline-years",
  "timeline-history",
  "open-records",
  "records",
  "map",
  "questions",
  "comparison",
  "latest-inspection",
  "serious",
  "sources",
] as const;
export type ReportPart = (typeof REPORT_PARTS)[number];

export interface AppConfig {
  /** Core's app key. */
  app: App;
  /** The app's public https address, for link previews. */
  siteUrl: string;
  /** The footer link on Home. */
  otherAppUrl: string;
  switches: Record<FeatureSwitch, boolean>;
  /** Required only when the matching switch is on. */
  services: { warehouseUrl?: string; explainUrl?: string; askUrl?: string; mapStyleUrl?: string };
  /** The app's report, in order. */
  report: { parts: ReportPart[] };
  search: { placeKind: "building" | "business" };
}

const HttpsUrl = z.string({ message: "must be text" }).refine(isHttpsUrl, { message: "must be an absolute https URL" });

/** The service each switch needs when it is on (requirement 2.3). */
const NEEDS: ReadonlyArray<[FeatureSwitch, keyof AppConfig["services"]]> = [
  ["warehouse", "warehouseUrl"],
  ["comparison", "warehouseUrl"],
  ["ai.explain", "explainUrl"],
  ["ai.ask", "askUrl"],
  ["map", "mapStyleUrl"],
];

export const AppConfigSchema: z.ZodType<AppConfig> = z
  .strictObject({
    app: AppSchema,
    siteUrl: HttpsUrl,
    otherAppUrl: HttpsUrl,
    switches: z.strictObject(Object.fromEntries(FEATURE_SWITCHES.map((name) => [name, z.boolean({ message: "must be true or false" })])) as Record<FeatureSwitch, z.ZodBoolean>),
    services: z.strictObject({
      warehouseUrl: HttpsUrl.optional(),
      explainUrl: HttpsUrl.optional(),
      askUrl: HttpsUrl.optional(),
      mapStyleUrl: HttpsUrl.optional(),
    }),
    report: z.strictObject({ parts: z.array(z.enum(REPORT_PARTS)).min(1, { message: "must list at least one part" }) }),
    search: z.strictObject({ placeKind: z.enum(["building", "business"]) }),
  })
  .superRefine((config, ctx) => {
    for (const [name, service] of NEEDS) {
      if (config.switches[name] && config.services[service] === undefined) {
        ctx.addIssue({ code: "custom", path: ["services", service], message: `is required while the "${name}" switch is on` });
      }
    }
    if (config.switches.comparison && !config.switches.warehouse) {
      ctx.addIssue({ code: "custom", path: ["switches", "comparison"], message: 'needs the "warehouse" switch on, because the comparison comes from the warehouse' });
    }
    const seen = new Set<ReportPart>();
    config.report.parts.forEach((part, i) => {
      if (seen.has(part)) ctx.addIssue({ code: "custom", path: ["report", "parts", i], message: `lists "${part}" more than once` });
      seen.add(part);
    });
  });

/**
 * The configuration checked with `AppConfigSchema`. A route renders a screen with it while `next build` prerenders the
 * page, so an invalid configuration fails the build with each field and its problem named (requirement 2.2).
 */
export function checkAppConfig(value: unknown): AppConfig {
  const parsed = AppConfigSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const lines = parsed.error.issues.map((issue) => `  ${issue.path.map(String).join(".") || "(the whole configuration)"}: ${issue.message}`);
  throw new Error(`The app configuration is invalid:\n${lines.join("\n")}`);
}

/** True when the switch is on. Screens read switches only through this (requirement 2.4). */
export function isOn(config: AppConfig, name: FeatureSwitch): boolean {
  return config.switches[name];
}
