/**
 * The data driver (design.md, "Live driver"): the interface every driver implements, its input schemas and its
 * result types. The live driver (`live-driver.ts`) reads the portals through the adapters. The warehouse driver
 * (later specs) implements the same interface and imports these types from here.
 */
import { z } from "zod";
import { AppSchema, KEY_RE, type CivicRecord, type Place, type Question, type Reject, type Result, type Summary } from "@civic-data-kit/core";
import { PORTAL_PROBLEMS } from "./errors";
import { EqualsSchema, MAX_EQUALS_LENGTH, MAX_SEARCH_LIMIT, type Equals } from "./types";

/** Every way a dataset can fail to cover a place, or a snapshot file can be refused. */
export const DRIVER_PROBLEM_CODES = [...PORTAL_PROBLEMS, "not-joined", "not-in-snapshot", "no-snapshot", "snapshot-invalid", "snapshot-incompatible", "address-spelling"] as const;
export type DriverProblemCode = (typeof DRIVER_PROBLEM_CODES)[number];

/** A problem with one dataset. The message comes from a `PortalError` message or names a file, so it holds no row values. */
export interface DriverProblem {
  code: DriverProblemCode;
  message: string;
  /** Column names, for `schema-drift`, `invalid-query` and `snapshot-incompatible`. */
  columns?: string[];
}

/** The scheme of place IDs built from an address (core's `{city}:addr:{normalisedAddress}`). */
export const ADDR_SCHEME = "addr";

/** The longest search text, in characters. */
export const MAX_SEARCH_TEXT = 1_000;
/** The longest place ID, in characters. */
export const MAX_PLACE_ID = 300;
/** The most `match` conditions for one dataset. */
export const MAX_MATCH_CONDITIONS = 10;

const CONTROL_RE = /[\u0000-\u001F\u007F]/;
const codePoints = (text: string): number => [...text].length;

/** A place ID split into its parts. The value is everything after the second colon. */
export interface PlaceIdParts {
  city: string;
  scheme: string;
  value: string;
}

/**
 * Splits a place ID `{city}:{scheme}:{value}` (domain model, `Place.placeId`). The city and the scheme are keys
 * (lower-case letters and digits joined by single hyphens), so the first two colons divide the parts. Undefined
 * when the ID does not have this form or its value is empty.
 */
export function parsePlaceId(placeId: string): PlaceIdParts | undefined {
  const first = placeId.indexOf(":");
  const second = first < 0 ? -1 : placeId.indexOf(":", first + 1);
  if (second < 0) return undefined;
  const city = placeId.slice(0, first);
  const scheme = placeId.slice(first + 1, second);
  const value = placeId.slice(second + 1);
  if (!KEY_RE.test(city) || !KEY_RE.test(scheme) || value === "") return undefined;
  return { city, scheme, value };
}

const CityKeySchema = z.string({ message: "must be text" }).regex(KEY_RE, { message: "must be a city key: lower-case letters and digits joined by single hyphens" });

export const SearchInputSchema = z.strictObject({
  city: CityKeySchema,
  app: AppSchema,
  /** What the user typed. It is cleaned before use and never placed in a message. */
  text: z.string({ message: "must be text" }).refine((t) => codePoints(t) <= MAX_SEARCH_TEXT, { message: `must have at most ${MAX_SEARCH_TEXT} characters` }),
  limit: z
    .int({ message: "must be a whole number" })
    .min(1, { message: "must be at least 1" })
    .max(MAX_SEARCH_LIMIT, { message: `must be at most ${MAX_SEARCH_LIMIT}` }),
});
export type SearchInput = z.infer<typeof SearchInputSchema>;

/**
 * `match` conditions for one dataset of an `addr:` place: at least one, because no conditions would read every row
 * of the dataset, and at most 10. The driver also checks that each column is one of that dataset's requested columns.
 */
const MatchSchema = z.record(
  z.string().regex(KEY_RE, { message: "must be a dataset key" }),
  z
    .array(EqualsSchema)
    .min(1, { message: "must give at least one condition" })
    .max(MAX_MATCH_CONDITIONS, { message: `must give at most ${MAX_MATCH_CONDITIONS} conditions` }),
);

export const ReadPlaceInputSchema = z
  .strictObject({
    city: CityKeySchema,
    app: AppSchema,
    placeId: z
      .string({ message: "must be text" })
      .min(1, { message: "must not be empty" })
      .refine((p) => codePoints(p) <= MAX_PLACE_ID, { message: `must have at most ${MAX_PLACE_ID} characters` }),
    /** `addr:` places only: dataset key to the conditions that select the place's rows (C23, decision 12). */
    match: MatchSchema.optional(),
  })
  .superRefine((input, ctx) => {
    if (!input.placeId.startsWith(`${input.city}:`)) {
      ctx.addIssue({ code: "custom", path: ["placeId"], message: `must start with "${input.city}:"` });
      return;
    }
    const parts = parsePlaceId(input.placeId);
    if (parts === undefined) {
      ctx.addIssue({ code: "custom", path: ["placeId"], message: "must have the form {city}:{scheme}:{value}, with a scheme of lower-case letters and digits joined by single hyphens and a value that is not empty" });
      return;
    }
    if (CONTROL_RE.test(parts.value)) ctx.addIssue({ code: "custom", path: ["placeId"], message: "must not hold control characters" });
    if (parts.scheme !== ADDR_SCHEME && codePoints(parts.value) > MAX_EQUALS_LENGTH) {
      ctx.addIssue({ code: "custom", path: ["placeId"], message: `must have an identifier value of at most ${MAX_EQUALS_LENGTH} characters` });
    }
    if (input.match !== undefined && parts.scheme !== ADDR_SCHEME) {
      ctx.addIssue({ code: "custom", path: ["match"], message: `is accepted only with a place ID in the ${ADDR_SCHEME}: form (requirement 9.11)` });
    }
  });
export type ReadPlaceInput = z.infer<typeof ReadPlaceInputSchema>;

/** One place found by a search. */
export interface PlaceHit {
  place: Place;
  /** `addr:` places only: dataset key to the conditions that select the place's rows. Pass it to `readPlace`. */
  match?: Record<string, Equals[]>;
}

/** How one dataset was read for a search or a report. */
export interface DatasetState {
  datasetKey: string;
  read: "live" | "snapshot" | "none";
  /** True when the dataset's rows for the place were read live, or from a snapshot that includes the place. */
  covered: boolean;
  /** When the data was loaded: the time of the live read, or the snapshot's `takenAt`. */
  loadedAt?: string;
  /** When the source last updated the dataset, when known. */
  sourceUpdatedAt?: string;
  stale: boolean;
  /** Set exactly when `read` is `snapshot`: screens show "snapshot from {date}". */
  snapshotTakenAt?: string;
  problems: DriverProblem[];
}

export interface SearchResult {
  hits: PlaceHit[];
  /** One per dataset of the app, in `datasetKey` order. Empty when the search text cleans to nothing. */
  datasets: DatasetState[];
}

export interface PlaceReport {
  place?: Place;
  records: CivicRecord[];
  rejects: Array<Reject & { datasetKey: string }>;
  /** Absent when no dataset covers the place. */
  summary?: Summary;
  questions: Question[];
  /** One per dataset of the app, in `datasetKey` order. */
  datasets: DatasetState[];
  stale: boolean;
  /**
   * True only when every dataset of the app covers the place, and no dataset was read by the address spelling of one
   * search hit (an `addr:` place, decision 22). Otherwise no screen may say that no records were found.
   */
  complete: boolean;
}

export interface DataDriver {
  search(input: SearchInput): Promise<Result<SearchResult>>;
  readPlace(input: ReadPlaceInput): Promise<Result<PlaceReport>>;
}
