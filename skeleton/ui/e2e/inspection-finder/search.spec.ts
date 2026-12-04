/**
 * Search (inspection-finder task 2.3, requirements 3.1, 4.1 to 4.4 and 18.1): picking a city, typing the start of a
 * trade name and of an address, choosing a suggestion and submitting a search, in New York and Chicago. Each
 * suggestion shows the trade name above the address; choosing one opens the business's report address. Every portal
 * request reads an Inspection Finder dataset (IF4). The names and addresses are the journey places of task 2.2; they
 * hold on the live portals while those businesses are listed, so these journeys also run with `pnpm test:e2e:live`.
 * A Chicago name search can take about 8 seconds on the live portal, so the waits for portal data allow 30 seconds.
 */
import type { Locator, Page } from "@playwright/test";
import config from "../../../../apps/inspection-finder/app.config";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AMERICANO, axeBothThemes, if4Problems, NAPKIN, reportPath } from "./journey";

const DATA_WAIT = { timeout: 30_000 };

// The live portals can take many seconds to answer (a Chicago name search about 8 s), so each test may take 90 s.
test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

/*
 * Controls are found by their markup and text, not by accessible name: in Playwright 1.65's Firefox, reading the
 * accessible name of an element with aria-labelledby (the city picker, the search field, the results section) and
 * then running axe crashes the page (microsoft/playwright#43967). Axe still checks every name.
 */
const picker = (page: Page): Locator => page.locator('form[role="search"] button[aria-haspopup="listbox"]');
const field = (page: Page): Locator => page.locator('form[role="search"] input[role="combobox"]');
const submitButton = (page: Page): Locator => page.locator('form[role="search"] button[type="submit"]');
const options = (page: Page, text: string): Locator => page.locator('[role="option"]').filter({ hasText: text });

/** Picks a city with the city picker, which writes it to `?city=`. */
async function pickCity(page: Page, name: string, key: string): Promise<void> {
  await picker(page).click();
  await page.locator('[role="option"]').filter({ hasText: new RegExp(`^${name}$`) }).click();
  await expect(page).toHaveURL(new RegExp(`\\?city=${key}$`));
  await expect(picker(page)).toHaveText(name);
}

/**
 * Opens Home with a city, and waits until React has hydrated the page and it shows that city, so the typing below
 * reaches the hydrated field (WebKit lost text typed before hydration).
 */
async function openHome(page: Page, key: string, name: string): Promise<void> {
  await page.goto(`/?city=${key}`);
  // React has hydrated the field once it has attached its props to the input element.
  await page.waitForFunction(() => {
    const input = document.querySelector('form[role="search"] input[role="combobox"]');
    return input !== null && Object.keys(input).some((key) => key.startsWith("__reactProps$"));
  });
  await expect(picker(page)).toHaveText(name);
}

/** The search field, filled with `text` in one input event, so each run makes the same requests. */
async function typeSearch(page: Page, text: string): Promise<Locator> {
  const box = field(page);
  await box.fill(text);
  return box;
}

/** Checks that a suggestion shows the trade name above the address. */
async function expectNameAboveAddress(option: Locator, tradeName: string, address: string): Promise<void> {
  const name = option.getByText(tradeName, { exact: true });
  const line = option.getByText(address, { exact: true });
  await expect(name).toBeVisible();
  await expect(line).toBeVisible();
  const [a, b] = [await name.boundingBox(), await line.boundingBox()];
  expect(a !== null && b !== null && a.y + a.height <= b.y + 0.5, "the trade name is above the address").toBe(true);
}

test("Home shows the search card and the links to Method and sources and Lease Check", async ({ page, axe }) => {
  await page.goto("/?city=nyc");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.home.headline);
  await expect(page.getByText(messages.home.intro)).toBeVisible();
  await expect(page.locator('form[role="search"] label').filter({ hasText: messages.home.searchLabel })).toBeVisible();
  await expect(field(page)).toHaveAttribute("placeholder", messages.home.searchPlaceholder);
  await expect(submitButton(page)).toHaveText(messages.home.searchSubmit);
  await expect(page.getByRole("link", { name: en["screen.methodLink"] }).first()).toHaveAttribute("href", "/method/");
  await expect(page.getByRole("link", { name: messages.otherApp.name })).toHaveAttribute("href", config.otherAppUrl);
  await axeBothThemes(page, axe);
});

test("New York: a trade name is suggested, and choosing it opens the report", async ({ page, axe }) => {
  await openHome(page, "chicago", "Chicago");
  await pickCity(page, "New York City", NAPKIN.city);
  await typeSearch(page, "5 napkin");
  const option = options(page, NAPKIN.tradeName);
  await expect(option).toBeVisible(DATA_WAIT);
  await expectNameAboveAddress(option, NAPKIN.tradeName, NAPKIN.address);
  await axeBothThemes(page, axe);
  await option.click();
  await expect(page).toHaveURL(reportPath(NAPKIN));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName, DATA_WAIT);
});

test("New York: an address is suggested, and Enter on it opens the report", async ({ page }) => {
  await openHome(page, NAPKIN.city, "New York City");
  const box = await typeSearch(page, "2315 broadway");
  const option = options(page, NAPKIN.tradeName);
  await expect(option).toBeVisible(DATA_WAIT);
  await expectNameAboveAddress(option, NAPKIN.tradeName, NAPKIN.address);
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(reportPath(NAPKIN));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName, DATA_WAIT);
});

test("New York: submitting lists the places that match", async ({ page, axe }) => {
  await openHome(page, NAPKIN.city, "New York City");
  await typeSearch(page, "5 napkin");
  await expect(options(page, NAPKIN.tradeName)).toBeVisible(DATA_WAIT);
  await submitButton(page).click();
  const results = page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: messages.home.resultsHeading }) });
  await expect(results.getByRole("heading", { level: 2 })).toBeFocused(DATA_WAIT);
  const row = results.locator(`[data-place="${NAPKIN.placeId}"]`);
  // The row's own lines; the link also holds the trade name, as screen-reader text, so each link has its own name.
  await expect(row.locator("p").getByText(NAPKIN.tradeName, { exact: true })).toBeVisible();
  await expect(row.locator("p").getByText(NAPKIN.address, { exact: true })).toBeVisible();
  await expect(row.getByRole("link")).toHaveAccessibleName(`${en["screen.results.seeReport"]} ${NAPKIN.tradeName}`);
  await expect(row.getByRole("link", { name: en["screen.results.seeReport"] })).toHaveAttribute("href", reportPath(NAPKIN));
  await axeBothThemes(page, axe);
  await row.getByRole("link", { name: en["screen.results.seeReport"] }).click();
  await expect(page).toHaveURL(reportPath(NAPKIN));
});

test("Chicago: a trade name is suggested, and choosing it opens the report", async ({ page, axe }) => {
  await openHome(page, "nyc", "New York City");
  await pickCity(page, "Chicago", AMERICANO.city);
  await typeSearch(page, "americano 1816");
  const found = options(page, AMERICANO.tradeName);
  await expect(found.first()).toBeVisible(DATA_WAIT);
  await expectNameAboveAddress(found.first(), AMERICANO.tradeName, AMERICANO.address);
  await axeBothThemes(page, axe);
  await found.first().click();
  await expect(page).toHaveURL(/^[^?]+\/report\/\?city=chicago&place=chicago%3Alicense%3A\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(AMERICANO.tradeName, DATA_WAIT);
});

test("Chicago: an address suggests the businesses at it", async ({ page }) => {
  await openHome(page, AMERICANO.city, "Chicago");
  await typeSearch(page, "1800 n lincoln");
  const option = options(page, AMERICANO.tradeName).first();
  await expect(option).toBeVisible(DATA_WAIT);
  await expectNameAboveAddress(option, AMERICANO.tradeName, AMERICANO.address);
  await option.click();
  await expect(page).toHaveURL(/^[^?]+\/report\/\?city=chicago&place=chicago%3Alicense%3A\d+$/);
});
