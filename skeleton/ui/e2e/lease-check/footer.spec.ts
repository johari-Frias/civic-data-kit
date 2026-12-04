/**
 * Lease Check footer, the city's disclaimer and terms (lease-check task 6.1, requirements 1.3, 14.4 and 16.4): on Home,
 * a building report and Method and sources, the fixed disclaimer, the right footer link, and the city's own
 * disclaimer after "The city wrote:" with its terms link, for New York City and Chicago. Every portal request reads a
 * Lease Check dataset (LC4).
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { cityTerms, leaseConfig, leaseMessages as lc, notLeaseCheckData, openHome, PLACES, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** The city's disclaimer, unchanged after "The city wrote:", and its terms link, inside `root`. */
async function expectCityTerms(page: Page, root: string, key: "nyc" | "chicago"): Promise<void> {
  const city = cityTerms(key);
  await expect(page.locator(root)).toContainText(`${en["record.cityWrote"]} ${city.disclaimer}`);
  const terms = page.locator(`${root} a[href="${city.url}"]`);
  await expect(terms).toHaveText(`${city.name}'s terms of use`);
}

for (const key of ["nyc", "chicago"] as const) {
  test(`Home in ${key === "nyc" ? "New York City" : "Chicago"}: the disclaimer, the other app and the city's terms`, async ({ page, axe }) => {
    await openHome(page, `/?city=${key}`);
    const footer = page.locator("footer");
    await expect(footer).toContainText(en["footer.disclaimer"]);
    await expect(footer).toContainText(lc.otherApp.prompt);
    await expect(footer.locator(`a[href="${leaseConfig.otherAppUrl}"]`)).toHaveText(lc.otherApp.name);
    await expect(footer.locator('a[href="/method/"]')).toHaveCount(0);
    await expectCityTerms(page, "footer", key);
    await axe();
  });
}

test("a building report in Chicago: the disclaimer, Method and sources, and Chicago's terms", async ({ page, axe }) => {
  await page.goto(reportPath(PLACES.chicago));
  await expect(page.locator("h1")).toHaveText(PLACES.chicago.address, PORTAL);
  const footer = page.locator("footer");
  await expect(footer).toContainText(en["footer.disclaimer"]);
  await expect(footer.locator('a[href="/method/"]')).toHaveText(en["screen.methodLink"]);
  await expectCityTerms(page, "footer", "chicago");
  await axe();
});

// New York's report from its snapshot, with every portal request aborted (written when New York's portal did not answer
// the full-table counts the live driver then asked for; Kiro log, lease-check task 6.1 and live-driver-row-count).
test.describe("New York", () => {
  test.use({ fault: "abort", fixedTime: "2026-11-27T12:00:00.000Z" });

  test("a building report from the snapshot: the disclaimer, Method and sources, and New York's terms", async ({ page, axe }) => {
    await page.goto(reportPath(PLACES.nycBoth));
    await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address, PORTAL);
    const footer = page.locator("footer");
    await expect(footer).toContainText(en["footer.disclaimer"]);
    await expect(footer.locator('a[href="/method/"]')).toHaveText(en["screen.methodLink"]);
    await expect(footer.locator(`a[href="${leaseConfig.otherAppUrl}"]`)).toHaveCount(0);
    await expectCityTerms(page, "footer", "nyc");
    await axe();
  });
});

test("Method and sources: the disclaimer, its own link marked, and each city's disclaimer and terms", async ({ page, axe }) => {
  await page.goto("/method/");
  const footer = page.locator("footer");
  await expect(footer).toContainText(en["footer.disclaimer"]);
  await expect(footer.locator('a[href="/method/"]')).toHaveAttribute("aria-current", "page");
  await expectCityTerms(page, "main", "nyc");
  await expectCityTerms(page, "main", "chicago");
  await axe();
});
