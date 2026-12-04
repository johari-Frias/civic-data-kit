/**
 * Saved places (kit-ui design.md "Saved places", requirement 12): one list per app in the browser's local storage,
 * under `cdk-saved:{app}`, as `{ "version": 1, "places": [...] }`. Each place holds only its city, place ID, match,
 * address, trade name for a business, and the time it was saved (requirement 12.2). Nothing here sends anything
 * anywhere (requirement 12.6).
 *
 * Storage that throws, or a stored value that fails the schema, makes both functions answer `{ ok: false }`, and the
 * stored value is never overwritten (requirement 12.5).
 */
import { EqualsSchema, ReadPlaceInputSchema, type Equals } from "@civic-data-kit/adapters";
import { KEY_RE, type App } from "@civic-data-kit/core";
import { z } from "zod";
import { t } from "../../messages/format";
import type { Locale } from "../../messages/keys";

/** The page title of the Saved screen, for the route's metadata (requirement 23.2). */
export function savedTitle(locale: Locale): string {
  return t(locale, "screen.saved.title");
}

export interface SavedPlace {
  city: string;
  placeId: string;
  /** `addr:` places only: the conditions of the search hit that select the place's rows. */
  match?: Record<string, Equals[]>;
  /** The address the report showed. */
  address: string;
  /** A business's trade name, as the report showed it. Never a person's name: buildings have none. */
  tradeName?: string;
  /** ISO date-time with an offset. */
  savedAt: string;
}

/** The place to save, before it is given the time it was saved. */
export type PlaceToSave = Omit<SavedPlace, "savedAt">;

/** The local storage key of an app's list (one list per app, requirement 12.2). */
export const savedKey = (app: App): string => `cdk-saved:${app}`;

/** The storage methods the store uses, so tests can hand in their own. */
export type SavedStorage = Pick<Storage, "getItem" | "setItem">;

const Text = z.string().min(1);

const SavedPlaceSchema = z.strictObject({
  city: z.string().regex(KEY_RE),
  placeId: Text,
  match: z.record(z.string().regex(KEY_RE), z.array(EqualsSchema)).optional(),
  address: Text,
  tradeName: Text.optional(),
  savedAt: z.iso.datetime({ offset: true }),
});

/** The stored value of one app's list: one entry per city and place ID, each one a report the driver accepts. */
function storedSchema(app: App) {
  return z
    .strictObject({ version: z.literal(1), places: z.array(SavedPlaceSchema) })
    .refine((value) => new Set(value.places.map(identity)).size === value.places.length, { message: "holds a place twice" })
    .refine(
      (value) =>
        value.places.every((p) => ReadPlaceInputSchema.safeParse(p.match === undefined ? { city: p.city, app, placeId: p.placeId } : { city: p.city, app, placeId: p.placeId, match: p.match }).success),
      { message: "holds a place the app cannot read" },
    );
}

/** One entry per city and place ID. */
function identity(place: Pick<SavedPlace, "city" | "placeId">): string {
  return JSON.stringify([place.city, place.placeId]);
}

/** Newest first, then by city and place ID, so every browser lists them in the same order (requirement 12.3). */
export function newestSavedFirst(a: SavedPlace, b: SavedPlace): number {
  const at = Date.parse(b.savedAt) - Date.parse(a.savedAt);
  if (at !== 0) return at;
  const ia = identity(a);
  const ib = identity(b);
  return ia < ib ? -1 : ia > ib ? 1 : 0;
}

/** Only the fields of `SavedPlace`, whatever else the object carries (property KU8). */
function fieldsOf(place: SavedPlace): SavedPlace {
  const out: SavedPlace = { city: place.city, placeId: place.placeId, address: place.address, savedAt: place.savedAt };
  if (place.match !== undefined) out.match = place.match;
  if (place.tradeName !== undefined) out.tradeName = place.tradeName;
  return out;
}

/** The app's local storage, or undefined where there is none or reading it throws (private modes, blocked storage). */
export function browserStorage(): SavedStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** Every saved place of the app, newest first. Nothing stored yet is an empty list. */
export function readSaved(storage: SavedStorage | undefined, app: App): { ok: true; places: SavedPlace[] } | { ok: false } {
  if (storage === undefined) return { ok: false };
  try {
    const text = storage.getItem(savedKey(app));
    if (text === null) return { ok: true, places: [] };
    const parsed = storedSchema(app).safeParse(JSON.parse(text) as unknown);
    if (!parsed.success) return { ok: false };
    return { ok: true, places: parsed.data.places.map((p) => fieldsOf(p as SavedPlace)).sort(newestSavedFirst) };
  } catch {
    return { ok: false };
  }
}

/** True when the place is saved, or `{ ok: false }` when saving is not available. */
export function isSaved(storage: SavedStorage | undefined, app: App, place: Pick<SavedPlace, "city" | "placeId">): { ok: true; saved: boolean } | { ok: false } {
  const read = readSaved(storage, app);
  if (!read.ok) return read;
  return { ok: true, saved: read.places.some((p) => identity(p) === identity(place)) };
}

/**
 * Saves the place with the time `now`, or removes it when it is saved already. `saved` tells which. When storage
 * cannot be read or written, or holds a value that fails the schema, nothing is written and the answer is
 * `{ ok: false }`.
 */
export function toggleSaved(storage: SavedStorage | undefined, app: App, place: PlaceToSave, now: Date = new Date()): { ok: true; saved: boolean } | { ok: false } {
  const read = readSaved(storage, app);
  if (!read.ok || storage === undefined) return { ok: false };
  const key = identity(place);
  const present = read.places.some((p) => identity(p) === key);
  const candidate = fieldsOf({ ...place, savedAt: now.toISOString() });
  const places = present ? read.places.filter((p) => identity(p) !== key) : [candidate, ...read.places];
  const value = { version: 1 as const, places };
  // A place the app could not read again is never written.
  if (!storedSchema(app).safeParse(value).success) return { ok: false };
  try {
    storage.setItem(savedKey(app), JSON.stringify(value));
  } catch {
    return { ok: false };
  }
  return { ok: true, saved: !present };
}
