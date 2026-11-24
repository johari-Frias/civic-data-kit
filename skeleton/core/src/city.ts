import { z } from "zod";
import { isKnownTimezone } from "./dates";
import { HttpsUrlSchema } from "./model";
import { fail, ok, problemsFromZod, type Result } from "./result";

export const KEY_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const APPS = ["lease-check", "inspection-finder"] as const;
export const AppSchema = z.enum(APPS);
export type App = z.infer<typeof AppSchema>;

export const CitySchema = z.strictObject({
  key: z.string().regex(KEY_RE, { message: "must be lower-case letters and digits, separated by single hyphens" }),
  name: z.string().min(1),
  region: z.string().min(1),
  timezone: z.string().refine(isKnownTimezone, { message: "must be an IANA time zone known to the platform" }),
  mapCentre: z.strictObject({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    zoom: z.number().min(0).max(22),
  }),
  apps: z
    .array(AppSchema)
    .min(1, { message: "must list at least one app" })
    .refine((apps) => new Set(apps).size === apps.length, { message: "must not list an app twice" }),
  terms: z.strictObject({
    url: HttpsUrlSchema,
    disclaimer: z.string().trim().min(1, { message: "must not be empty" }),
  }),
});
export type City = z.infer<typeof CitySchema>;

export function parseCity(json: unknown, file?: string): Result<City> {
  const parsed = CitySchema.safeParse(json);
  return parsed.success ? ok(parsed.data) : fail(problemsFromZod(parsed.error, file));
}
