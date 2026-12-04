/**
 * The footer, the city's disclaimer and terms (inspection-finder task 6.1, requirement 18.4): the fixed disclaimer on
 * Home, the report and Method and sources; the footer link to Lease Check on Home and to Method and sources elsewhere;
 * the chosen city's own disclaimer, unchanged after "The city wrote:", and its terms of use on Home and the report;
 * and every city's on Method and sources. Every portal request reads an Inspection Finder dataset (IF4).
 */
import type { Locator } from "@playwright/test";
import config from "../../../../apps/inspection-finder/app.config";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { axeBothThemes, cityOf, if4Problems, NAPKIN, reportPath } from "./journey";

const DATA_WAIT = { timeout: 30_000 };
const NYC = cityOf("nyc");
const CHICAGO = cityOf("chicago");

// The live portals can take many seconds to answer (a Chicago name search about 8 s), so each test may take 90 s.
test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

/** Checks a city's own disclaimer, unchanged, and the link to its terms of use inside `scope`. */
async function expectCityTerms(scope: Locator, city: { name: string; terms: { url: string; disclaimer: string } }): Promise<void> {
  await expect(scope.getByText(en["footer.cityDisclaimer"].replace("{disclaimer}", city.terms.disclaimer), { exact: true })).toBeVisible();
  await expect(scope.getByRole("link", { name: en["footer.cityTerms"].replace("{city}", city.name) })).toHaveAttribute("href", city.terms.url);
}

test("Home: the disclaimer, the link to Lease Check and the chosen city's disclaimer and terms", async ({ page, axe }) => {
  for (const [key, city] of [["nyc", NYC], ["chicago", CHICAGO]] as const) {
    await page.goto(`/?city=${key}`);
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText(en["footer.disclaimer"], { exact: true })).toBeVisible();
    await expect(footer.getByText(messages.otherApp.prompt)).toBeVisible();
    await expect(footer.getByRole("link", { name: messages.otherApp.name })).toHaveAttribute("href", config.otherAppUrl);
    await expect(footer.getByRole("link", { name: en["screen.methodLink"] })).toHaveCount(0);
    await expectCityTerms(footer, city);
    await axeBothThemes(page, axe);
  }
});

test("report: the disclaimer, the link to Method and sources and New York's disclaimer and terms", async ({ page, axe }) => {
  await page.goto(reportPath(NAPKIN));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName, DATA_WAIT);
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByText(en["footer.disclaimer"], { exact: true })).toBeVisible();
  await expect(footer.getByRole("link", { name: en["screen.methodLink"] })).toHaveAttribute("href", "/method/");
  await expect(footer.getByRole("link", { name: messages.otherApp.name })).toHaveCount(0);
  await expectCityTerms(footer, NYC);
  await axeBothThemes(page, axe);
});

test("Method and sources: the disclaimer, its own footer link marked current, and every city's disclaimer and terms", async ({ page, axe }) => {
  await page.goto("/method/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByText(en["footer.disclaimer"], { exact: true })).toBeVisible();
  await expect(footer.getByRole("link", { name: en["screen.methodLink"] })).toHaveAttribute("aria-current", "page");
  const terms = page.getByRole("main");
  await expect(terms.getByRole("heading", { name: en["screen.method.terms.heading"] })).toBeVisible();
  await expectCityTerms(terms, NYC);
  await expectCityTerms(terms, CHICAGO);
  await axeBothThemes(page, axe);
});
