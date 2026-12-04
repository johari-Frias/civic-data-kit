/**
 * The report address (kit-ui design.md "Report address"): `/report/?city={key}&place={placeId}`, with `&m={match}` for
 * places in the `addr:` form, where `m` is the base64url encoding of the search hit's match as UTF-8 JSON. Nothing
 * else ever enters the address: no search text and no tracking parameter (requirements 5.6, 26.6).
 */
import { ADDR_SCHEME, EqualsSchema, parsePlaceId, ReadPlaceInputSchema, type Equals } from "@civic-data-kit/adapters";
import { KEY_RE, type App } from "@civic-data-kit/core";

export interface ReportTarget {
  city: string;
  placeId: string;
  /** `addr:` places only: dataset key to the conditions that select the place's rows. */
  match?: Record<string, Equals[]>;
}

/** The page of the static export that shows a report (`report/index.html`, with `trailingSlash: true`). */
export const REPORT_PATH = "/report/";

const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;

/** base64url of the UTF-8 JSON of a value, without padding: the form of `m` and of the focused-records hash. */
export function encodeJson(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The value a base64url text of UTF-8 JSON encodes, or undefined when the text is not one. */
export function decodeJson(text: string): unknown {
  if (!BASE64URL_RE.test(text) || text.length % 4 === 1) return undefined;
  try {
    const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    return undefined;
  }
}

/** base64url of the UTF-8 JSON of a match, without padding. */
export function encodeMatch(match: Record<string, Equals[]>): string {
  return encodeJson(match);
}

/** The match an `m` value encodes, or undefined when it is not base64url of UTF-8 JSON of conditions per dataset. */
export function decodeMatch(text: string): Record<string, Equals[]> | undefined {
  const value = decodeJson(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const match: Record<string, Equals[]> = {};
  for (const [key, conditions] of Object.entries(value)) {
    // Dataset keys only, so no key such as "__proto__" can reach the object.
    if (!KEY_RE.test(key) || !Array.isArray(conditions)) return undefined;
    const parsed: Equals[] = [];
    for (const condition of conditions) {
      const one = EqualsSchema.safeParse(condition);
      if (!one.success) return undefined;
      parsed.push(one.data);
    }
    match[key] = parsed;
  }
  return match;
}

/** The address of a place's report. `m` is added only for an `addr:` place with a match (requirement 5.2). */
export function reportHref(target: ReportTarget): string {
  const query = new URLSearchParams({ city: target.city, place: target.placeId });
  if (target.match !== undefined && parsePlaceId(target.placeId)?.scheme === ADDR_SCHEME) query.set("m", encodeMatch(target.match));
  return `${REPORT_PATH}?${query.toString()}`;
}

/**
 * The report a query string names (`location.search`, with or without its `?`), or undefined when it holds any key
 * other than `city`, `place` and `m`, a key twice, no city or place, an `m` that does not decode, or a target the
 * driver would refuse for the app (requirement 5.5). Then no request is made.
 */
export function parseReportQuery(search: string, app: App): ReportTarget | undefined {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const keys = [...query.keys()];
  if (keys.some((k) => k !== "city" && k !== "place" && k !== "m") || new Set(keys).size !== keys.length) return undefined;
  const city = query.get("city");
  const placeId = query.get("place");
  if (city === null || placeId === null) return undefined;
  const m = query.get("m");
  const match = m === null ? undefined : decodeMatch(m);
  if (m !== null && match === undefined) return undefined;
  const input = match === undefined ? { city, app, placeId } : { city, app, placeId, match };
  if (!ReadPlaceInputSchema.safeParse(input).success) return undefined;
  return match === undefined ? { city, placeId } : { city, placeId, match };
}
