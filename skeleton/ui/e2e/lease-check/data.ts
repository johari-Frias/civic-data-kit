/**
 * What the Lease Check journeys share: the places chosen in lease-check task 2.2 (each checked on the live portal, with
 * the evidence in docs/kiro-log.md), the app's wording, and property LC4.
 *
 * LC4 (lease-check design.md "Correctness properties", requirement 3.2): every portal request of a journey reads a
 * dataset whose mapping `app` is `lease-check`. Each request is matched against the mappings of both apps, so a
 * request for an Inspection Finder dataset is named as one, not only refused as unknown.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseMessages from "../../../../apps/lease-check/messages/en";
import { appMappings, mappingFor, type AppMapping } from "../portal";

export { leaseConfig, leaseMessages };

/** The repository root, from this file. */
const ROOT = join(import.meta.dirname, "..", "..", "..", "..");

/** A city's name and terms, read from its `city.json`. */
export function cityTerms(key: "nyc" | "chicago"): { name: string; url: string; disclaimer: string } {
  const city = JSON.parse(readFileSync(join(ROOT, "cities", key, "city.json"), "utf8")) as { name: string; terms: { url: string; disclaimer: string } };
  return { name: city.name, url: city.terms.url, disclaimer: city.terms.disclaimer };
}

/** Lease Check's journey places, chosen in task 2.2. */
export const PLACES = {
  /** 411 WEST 24 STREET, MANHATTAN: open and closed records in both New York datasets, and in the snapshots. */
  nycBoth: { city: "nyc", placeId: "nyc:hpd-building:31602", address: "411 WEST 24 STREET", locality: "MANHATTAN", typed: "411 West 24" },
  /** A New York building ID with no row in either dataset (count(*) = 0 in both on the live portal). */
  nycNone: { city: "nyc", placeId: "nyc:hpd-building:999999999" },
  /** 1006 1 AVENUE, MANHATTAN: a building with records that the snapshots do not hold. */
  nycNotInSnapshot: { city: "nyc", placeId: "nyc:hpd-building:3" },
  /** 4335 W MAYPOLE AVE: open and closed Chicago building violations, and in Chicago's snapshot. */
  chicago: { city: "chicago", placeId: "chicago:property-group:1504", address: "4335 W MAYPOLE AVE", typed: "4335 W Maypole" },
  /** A Chicago property group with no building violation (count(*) = 0 on the live portal). */
  chicagoNone: { city: "chicago", placeId: "chicago:property-group:999999999" },
} as const;

/** The report address of a place, as kit-ui's `reportHref` writes it for a place ID. */
export function reportPath(place: { city: string; placeId: string }): string {
  return `/report/?city=${encodeURIComponent(place.city)}&place=${encodeURIComponent(place.placeId)}`;
}

/** The mappings of both apps, each once. */
function everyMapping(): AppMapping[] {
  const byPath = new Map<string, AppMapping>();
  for (const m of [...appMappings("lease-check", ROOT), ...appMappings("inspection-finder", ROOT)]) byPath.set(m.path, m);
  return [...byPath.values()];
}

const MAPPINGS = everyMapping();

/**
 * The portal requests among `requests` that do not read a Lease Check dataset, as sentences. Requests to the page's
 * own origin are the app's files and are left out.
 */
export function notLeaseCheckData(requests: readonly string[], pageOrigin: string): string[] {
  const problems: string[] = [];
  for (const href of requests) {
    const url = new URL(href);
    if (url.origin === pageOrigin || url.protocol === "data:" || url.protocol === "blob:") continue;
    const owner = mappingFor(url, MAPPINGS);
    if (!owner.ok) problems.push(owner.problem);
    else if (owner.mapping.mapping.app !== "lease-check") problems.push(`${url.origin}${url.pathname} reads ${owner.mapping.path}, an ${owner.mapping.mapping.app} dataset`);
  }
  return problems;
}

/** The number of portal requests among `requests`. */
export function portalRequestCount(requests: readonly string[], pageOrigin: string): number {
  return requests.filter((href) => new URL(href).origin !== pageOrigin && /^https:/.test(href)).length;
}

/**
 * Locators. Every element is found by its markup (CSS, `data-` attributes and roles in attribute selectors), and its
 * wording is checked with `toHaveText` or `toContainText`. The journeys never use `getByRole` with a name,
 * `getByText`, `getByLabel` or `filter({ hasText })`: in Playwright 1.65.2's Firefox, after any of them ran on a page,
 * axe's `button-name` rule crashed the page ("Page crashed") on the city picker, whose name comes from
 * `aria-labelledby`. It happens on the deployed build too, and resetting the attribute avoids it, so it is the
 * browser's, as Playwright issue 43967 describes (both Playwright and axe read `ariaLabelledByElements`).
 */
export const searchForm = (page: Page) => page.locator('form[role="search"]');
export const cityPicker = (page: Page) => searchForm(page).locator('button[aria-haspopup="listbox"]');
export const addressBox = (page: Page) => searchForm(page).locator('input[role="combobox"]');
export const submitButton = (page: Page) => searchForm(page).locator('button[type="submit"]');
/** The visible label of a field of the search form. */
export const fieldLabel = (page: Page) => searchForm(page).locator("label[for]");
/** The suggestion of a place: React Aria keys each option by the place ID. */
export const suggestion = (page: Page, placeId: string) => page.locator(`[role="listbox"] [role="option"][data-key="${placeId}"]`);

/**
 * Opens Home and waits until React has hydrated the search field, so typing reaches the search. Text typed into the
 * server-rendered field before that starts no search (seen in WebKit, whose hydration took longest).
 */
export async function openHome(page: Page, path = "/"): Promise<void> {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.waitForFunction(() => {
    const input = document.querySelector('form[role="search"] input');
    return input !== null && Object.keys(input).some((key) => key.startsWith("__reactProps"));
  });
  // two frames, so the effects that follow hydration (the chosen city, the search store) have run
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

/**
 * The journey whose recordings hold New York's report of `PLACES.nycBoth` with every answer the live driver asks for.
 * While recording on 4 December 2026, New York's portal did not answer the driver's full-table `count(*)` within its
 * 15 seconds (58 s to more than 200 s by hand), so later recordings of that report lack them; this one has them.
 * Journeys that show that report open it the same way, through search, and replay these recordings.
 */
export const NYC_REPORT_JOURNEY = "search-new-york-pick-the-city-type-an-address-and-choose-the-suggestion";

/** Opens New York's report of `PLACES.nycBoth` through Home, as the journey `NYC_REPORT_JOURNEY` does. */
export async function openNycReportThroughSearch(page: Page): Promise<void> {
  await openHome(page, "/?city=nyc");
  await addressBox(page).fill(PLACES.nycBoth.typed);
  await suggestion(page, PLACES.nycBoth.placeId).click({ timeout: 45_000 });
}

/** Chooses a city by its key with the city picker. */
export async function pickCity(page: Page, cityKey: string): Promise<void> {
  await cityPicker(page).click();
  await page.locator(`[role="dialog"] [role="option"][data-key="${cityKey}"]`).click();
}

/** The results section of Home (`HomeResults`), and one place's row in it. */
export const resultRow = (page: Page, placeId: string) => page.locator(`main section [data-place="${placeId}"]`);
/** Waits until the page's fonts are loaded, so screenshots and measurements use the designed typefaces. */
export async function fontsReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}
