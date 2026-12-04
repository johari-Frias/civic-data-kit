/**
 * Lease Check search (lease-check task 2.3, requirements 3.1, 4.1 to 4.4 and 16.1): pick a city, type an address,
 * choose a suggestion, submit a search and open a building report, in New York City and Chicago, with axe on every
 * state. The places are those of task 2.2 (`data.ts`). Every portal request reads a Lease Check dataset (LC4).
 * Elements are found by markup only (`data.ts` "Locators").
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { addressBox, cityPicker, fieldLabel, leaseMessages as lc, notLeaseCheckData, openHome, pickCity, PLACES, reportPath, resultRow, submitButton, suggestion } from "./data";

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** Waits on answers from the portals: real ones when recording or live, which can take many seconds. */
const PORTAL = { timeout: 45_000 };

test.describe.configure({ timeout: 120_000 });

/** Waits for the report of a chosen place: the address card's heading is the page's one top-level heading. */
async function expectReportOf(page: Page, place: { city: string; placeId: string; address: string }): Promise<void> {
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === reportPath(place));
  await expect(page.locator("h1")).toHaveText(place.address, PORTAL);
  await expect(page.locator("main")).toContainText(en["screen.report.shown"]);
}

/** Types the start of an address, waits for the place's suggestion, closes the list and submits the text. */
async function submitAddress(page: Page, typed: string, placeId: string): Promise<void> {
  await addressBox(page).fill(typed);
  await expect(suggestion(page, placeId)).toBeVisible(PORTAL);
  await addressBox(page).press("Escape");
  await submitButton(page).click();
}

test("New York: pick the city, type an address and choose the suggestion", async ({ page, axe }) => {
  const place = PLACES.nycBoth;
  await openHome(page);
  await expect(page.locator("h1")).toHaveText(lc.home.headline);
  await expect(page.locator("main")).toContainText(lc.home.intro);
  await expect(fieldLabel(page)).toHaveText(lc.home.searchLabel);
  await expect(addressBox(page)).toHaveAttribute("placeholder", lc.home.searchPlaceholder);
  await expect(submitButton(page)).toHaveText(lc.home.searchSubmit);
  await expect(page.locator('main a[href="/method/"]')).toHaveText(en["screen.methodLink"]);
  await axe();

  await pickCity(page, place.city);
  await expect(cityPicker(page)).toContainText("New York City");
  await expect(page).toHaveURL(/\/\?city=nyc$/);
  await addressBox(page).fill(place.typed);
  const option = suggestion(page, place.placeId);
  await expect(option).toBeVisible(PORTAL);
  await expect(option).toContainText(place.address);
  await expect(option).toContainText(place.locality);
  await axe();

  await option.click();
  await expectReportOf(page, place);
  await expect(page.locator("main")).toContainText(place.locality);
  await axe();
});

test("New York: submit an address and open a building that matches", async ({ page, axe }) => {
  const place = PLACES.nycBoth;
  await openHome(page, "/?city=nyc");
  await expect(cityPicker(page)).toContainText("New York City");
  await submitAddress(page, place.typed, place.placeId);

  const row = resultRow(page, place.placeId);
  await expect(row).toContainText(place.address, PORTAL);
  await expect(page.locator("main section h2")).toHaveText(lc.home.resultsHeading);
  await expect(row).toContainText(place.locality);
  const link = row.locator("a");
  await expect(link).toHaveAccessibleName(`${en["screen.results.seeReport"]} ${place.address}`);
  await expect(link).toHaveAttribute("href", reportPath(place));
  await axe();

  await link.click();
  await expectReportOf(page, place);
  await axe();
});

test("Chicago: pick the city, type an address and choose the suggestion", async ({ page, axe }) => {
  const place = PLACES.chicago;
  await openHome(page, "/?city=nyc");
  await expect(cityPicker(page)).toContainText("New York City");
  await pickCity(page, place.city);
  await expect(cityPicker(page)).toContainText("Chicago");
  await expect(page).toHaveURL(/\/\?city=chicago$/);
  await addressBox(page).fill(place.typed);
  const option = suggestion(page, place.placeId);
  await expect(option).toBeVisible(PORTAL);
  await expect(option).toContainText(place.address);
  await axe();

  await option.click();
  await expectReportOf(page, place);
  await axe();
});

test("Chicago: submit an address and open a building that matches", async ({ page, axe }) => {
  const place = PLACES.chicago;
  await openHome(page, "/?city=chicago");
  await expect(cityPicker(page)).toContainText("Chicago");
  await submitAddress(page, place.typed, place.placeId);

  const row = resultRow(page, place.placeId);
  await expect(row).toContainText(place.address, PORTAL);
  await expect(page.locator("main section h2")).toHaveText(lc.home.resultsHeading);
  const link = row.locator("a");
  await expect(link).toHaveAccessibleName(`${en["screen.results.seeReport"]} ${place.address}`);
  await expect(link).toHaveAttribute("href", reportPath(place));
  await axe();

  await link.click();
  await expectReportOf(page, place);
  await axe();
});
