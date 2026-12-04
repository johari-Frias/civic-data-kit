/**
 * What the Inspection Finder journeys share (inspection-finder design.md "End-to-end journeys"): the journey places
 * chosen in task 2.2, axe in both colour schemes, and property IF4.
 *
 * Journey places, checked live on 4 December 2026 with the Socrata tools (evidence in docs/kiro-log.md):
 * - `NAPKIN`: New York, several inspections with critical violations, held by the snapshot.
 * - `PIZZA`: New York, a business the snapshot does not hold.
 * - `NO_ROWS`: a New York `camis` with no rows.
 * - `AMERICANO`: Chicago, several inspections, held by the snapshot.
 * - `BUFFET`: Austin, held by the snapshot (below).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { appMappings, mappingFor, portalOrigins } from "../portal";

export const NAPKIN = { city: "nyc", placeId: "nyc:camis:41460077", tradeName: "5 NAPKIN BURGER", address: "2315 BROADWAY", camis: "41460077" } as const;
export const PIZZA = { city: "nyc", placeId: "nyc:camis:50178552", tradeName: "PIZZA EXPRESS" } as const;
export const NO_ROWS = { city: "nyc", placeId: "nyc:camis:99999999" } as const;
export const AMERICANO = { city: "chicago", placeId: "chicago:license:2939260", tradeName: "AMERICANO 1816", address: "1800 N LINCOLN AVE" } as const;
/**
 * Austin, 13 inspections in `cities/austin/snapshots/food-inspections.2026-12-04.json` (inspection-finder tasks 10
 * and 11). Its journeys read that snapshot with the portal failing, so they need no recording.
 */
export const BUFFET = { city: "austin", placeId: "austin:facility:11798933", tradeName: "Buffet Palace" } as const;
/** The clock of the Austin snapshot journeys: a day after Austin's snapshot was taken. */
export const AFTER_AUSTIN_SNAPSHOT = "2026-12-05T12:00:00.000Z";

/** The report address of a place, as `reportHref` writes it for a place that is not in the `addr:` form. */
export function reportPath(place: { city: string; placeId: string }): string {
  return `/report/?${new URLSearchParams({ city: place.city, place: place.placeId }).toString()}`;
}

/** The New York record link of a business: the mapping's `recordUrlTemplate` with its `camis`. */
export function nycRecordUrl(camis: string): string {
  return `https://a816-health.nyc.gov/ABCEatsRestaurants/#!/Search/${camis}`;
}

/** A pattern for a whole message, with each placeholder filled by any text. */
export function templateRe(template: string): RegExp {
  return new RegExp(`^${template.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{[a-zA-Z]+\\\}/g, ".+")}$`);
}

/** Runs axe on the page as it is in the light and the dark colour scheme. */
export async function axeBothThemes(page: Page, axe: () => Promise<void>): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await axe();
  }
}

const ROOT = join(import.meta.dirname, "..", "..", "..", "..");
const OWN = appMappings("inspection-finder", ROOT);
const OTHER = appMappings("lease-check", ROOT);
const PORTALS = portalOrigins([...OWN, ...OTHER]);

/** A city's name and its own disclaimer and terms, as its `city.json` gives them. */
export function cityOf(key: string): { name: string; terms: { url: string; disclaimer: string } } {
  return JSON.parse(readFileSync(join(ROOT, "cities", key, "city.json"), "utf8")) as { name: string; terms: { url: string; disclaimer: string } };
}

/** The requests that went to a portal of either app. */
export function portalRequests(requests: readonly string[]): string[] {
  return requests.filter((href) => PORTALS.has(new URL(href).origin));
}

/**
 * Property IF4: every request to a portal of either app reads a dataset whose mapping `app` is `inspection-finder`.
 * Returns one sentence per request that does not, naming its endpoint; an empty list when all do.
 */
export function if4Problems(requests: readonly string[]): string[] {
  return requests.flatMap((href) => {
    const url = new URL(href);
    if (!PORTALS.has(url.origin)) return [];
    const own = mappingFor(url, OWN);
    if (!own.ok || own.mapping.mapping.app !== "inspection-finder") return [`${url.origin}${url.pathname} reads no Inspection Finder dataset`];
    if (mappingFor(url, OTHER).ok) return [`${url.origin}${url.pathname} also reads a Lease Check dataset`];
    return [];
  });
}
