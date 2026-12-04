/**
 * The Glossary screen of Lease Check (kit-ui task 11, S3; requirements 10.1 to 10.4, 28.2) on the static build. Every
 * glossary entry under `cities/` is a draft (`"reviewed": false`), so the build holds none and the screen says, for
 * the chosen city, that no plain explanations have been reviewed yet; no draft appears. The city picker changes the
 * city, the address keeps only `?city=`, and the footer shows that city's disclaimer and terms. The screen reads
 * nothing from the portals. Elements are found by markup only (see `data.ts`, "Locators").
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { shootForReview } from "../actions";
import { expect, test } from "../fixtures";
import type { Theme } from "../screens";
import { portalRequestCount } from "./data";

const APP = "lease-check";
// Four axe runs and two review screenshots take most of Playwright's default 30 s in Firefox, so closing the context
// then ran out of time (three failures on 4 December). The same budget as the other journeys that do this much.
test.describe.configure({ timeout: 120_000 });
const ROOT = join(import.meta.dirname, "..", "..", "..", "..");
const cityOf = (key: string): { name: string; terms: { url: string; disclaimer: string } } => JSON.parse(readFileSync(join(ROOT, "cities", key, "city.json"), "utf8")) as { name: string; terms: { url: string; disclaimer: string } };
/** The cities whose `city.json` lists the app, read from `cities/`. */
const appCities = (app: string): string[] => readdirSync(join(ROOT, "cities")).filter((key) => existsSync(join(ROOT, "cities", key, "city.json")) && (JSON.parse(readFileSync(join(ROOT, "cities", key, "city.json"), "utf8")) as { apps: string[] }).apps.includes(app));
const noneFor = (key: string): string => en["screen.glossary.none"].replace("{city}", cityOf(key).name);

const picker = (page: Page) => page.locator('main button[aria-haspopup="listbox"]');
const empty = (page: Page) => page.locator("main [data-glossary-empty]");

/** axe in both colour schemes; with `shot`, the S3 screenshot for the owner's review (PLAN.md "Needs you"). */
async function axeBothThemes(page: Page, axe: () => Promise<void>, shot?: { project: string; name: string }): Promise<void> {
  for (const colorScheme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme });
    await axe();
    if (shot !== undefined) await shootForReview(page, shot.project, APP, shot.name, colorScheme);
  }
}

test("the glossary: no reviewed entry for the city yet, and another city chosen with the picker", async ({ page, axe, portal, baseURL }, testInfo) => {
  await page.goto("/glossary/?city=nyc", { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toHaveText(en["screen.glossary.title"]);
  await expect(empty(page)).toHaveText(noneFor("nyc"));
  await expect(page.locator("main [data-category]")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(en["record.standardWording"]);
  await expect(page.locator("footer")).toContainText(cityOf("nyc").terms.disclaimer);
  await axeBothThemes(page, axe, { project: testInfo.project.name, name: "s3-glossary-empty" });

  await picker(page).click();
  await page.locator('[role="dialog"] [role="option"][data-key="chicago"]').click();
  await expect(empty(page)).toHaveText(noneFor("chicago"));
  await expect(page).toHaveURL(/\/glossary\/\?city=chicago$/);
  await expect(page.locator("footer")).toContainText(cityOf("chicago").terms.disclaimer);
  await expect(page.locator(`footer a[href="${cityOf("chicago").terms.url}"]`)).toBeVisible();
  await axeBothThemes(page, axe);

  expect(portalRequestCount(portal.requests, new URL(baseURL ?? "http://invalid").origin), "requests to a portal").toBe(0);
});

test("the glossary without ?city= shows the first city by name", async ({ page }) => {
  await page.goto("/glossary/", { waitUntil: "networkidle" });
  const first = appCities(APP).map((key) => ({ key, name: cityOf(key).name })).sort((a, b) => a.name.localeCompare(b.name, "en"))[0] as { key: string };
  await expect(empty(page)).toHaveText(noneFor(first.key));
  await page.locator("header a").first().click();
  await expect(page).toHaveURL(new RegExp(`/\\?city=${first.key}$`));
});
