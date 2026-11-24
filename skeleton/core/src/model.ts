import { z } from "zod";
import { isCalendarDate } from "./dates";

export const SEVERITIES = ["high", "medium", "low", "info", "unknown"] as const;
export const STATUSES = ["open", "closed", "other"] as const;
export const RECORD_KINDS = ["violation", "complaint", "inspection", "service-request", "permit"] as const;
export const PLACE_KINDS = ["building", "business"] as const;

export const SeveritySchema = z.enum(SEVERITIES);
export const StatusSchema = z.enum(STATUSES);
export const RecordKindSchema = z.enum(RECORD_KINDS);
export const PlaceKindSchema = z.enum(PLACE_KINDS);

export type Severity = z.infer<typeof SeveritySchema>;
export type Status = z.infer<typeof StatusSchema>;
export type RecordKind = z.infer<typeof RecordKindSchema>;
export type PlaceKind = z.infer<typeof PlaceKindSchema>;

/** True for an absolute `https` URL. */
export function isHttpsUrl(text: string): boolean {
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
}

export const IsoDateSchema = z.string().refine(isCalendarDate, { message: "must be a real calendar day written as YYYY-MM-DD" });
export const IsoDateTimeSchema = z.iso.datetime({ offset: true, message: "must be an ISO 8601 date-time with a time zone" });
export const HttpsUrlSchema = z.string().refine(isHttpsUrl, { message: "must be an absolute https URL" });

const NonEmpty = z.string().min(1, { message: "must not be empty" });

export const PlaceSchema = z.strictObject({
  placeId: NonEmpty,
  city: NonEmpty,
  kind: PlaceKindSchema,
  address: NonEmpty,
  normalisedAddress: z.string(),
  locality: NonEmpty.optional(),
  postcode: NonEmpty.optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  officialIds: z.record(z.string(), z.string()).optional(),
  tradeName: NonEmpty.optional(),
  unitCount: z.number().int().nonnegative().optional(),
});
export type Place = z.infer<typeof PlaceSchema>;

export const CivicRecordSchema = z.strictObject({
  id: NonEmpty,
  city: NonEmpty,
  datasetKey: NonEmpty,
  kind: RecordKindSchema,
  placeId: NonEmpty,
  eventDate: IsoDateSchema,
  closedDate: IsoDateSchema.optional(),
  status: StatusSchema,
  severity: SeveritySchema,
  sourceSeverityLabel: NonEmpty.optional(),
  category: NonEmpty.optional(),
  /** The source text, unchanged. Absent when the dataset has no safe description column (C15). */
  description: NonEmpty.optional(),
  result: NonEmpty.optional(),
  grade: NonEmpty.optional(),
  score: z.number().optional(),
  sourceUrl: HttpsUrlSchema,
  loadedAt: IsoDateTimeSchema,
});
export type CivicRecord = z.infer<typeof CivicRecordSchema>;

const CountsSchema = z.strictObject({
  open: z.number().int().nonnegative(),
  closed: z.number().int().nonnegative(),
});

export const SummarySchema = z.strictObject({
  placeId: NonEmpty,
  total: z.number().int().nonnegative(),
  open: z.number().int().nonnegative(),
  closed: z.number().int().nonnegative(),
  bySeverity: z.strictObject({
    high: CountsSchema,
    medium: CountsSchema,
    low: CountsSchema,
    info: CountsSchema,
    unknown: CountsSchema,
  }),
  mostRecent: z.strictObject({ id: NonEmpty, eventDate: IsoDateSchema }).optional(),
  byYear: z.array(z.strictObject({ year: z.number().int(), count: z.number().int().nonnegative() })),
  dataLoadedAt: IsoDateTimeSchema,
  stale: z.boolean(),
});
export type Summary = z.infer<typeof SummarySchema>;
