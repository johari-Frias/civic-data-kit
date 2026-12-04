/**
 * Inspection Finder: saving a business (inspection-finder task 14.1, requirement 13.1; kit-ui requirement 12): the Save
 * chip of S2 on the report, the Saved screen at /saved/ (S5) with the trade name and address, its report link and
 * Remove button, kept in this browser only under `cdk-saved:inspection-finder`, apart from Lease Check's list, and
 * nothing sent anywhere. The unavailable state (S12) when the browser blocks storage. The report is Chicago's
 * AMERICANO 1816, replayed from the recordings of the report journeys.
 */
import { en } from "../../src/messages/en";
import { blockStorage, openReport, PORTAL, savedRow, saveChip, shootForReview, storedSaved } from "../actions";
import { expect, test } from "../fixtures";
import type { Theme } from "../screens";
import { AMERICANO, axeBothThemes, if4Problems, reportPath } from "./journey";

test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const ALLOWED = ["address", "city", "match", "placeId", "savedAt", "tradeName"];

test("save a business from its report, see it on the Saved screen apart from Lease Check's, and remove it", async ({ page, axe, app, portal }, testInfo) => {
  await page.addInitScript(() => {
    // A Lease Check list on the same origin would be another app's: Inspection Finder never reads or changes it.
    if (window.localStorage.getItem("cdk-saved:lease-check") === null) window.localStorage.setItem("cdk-saved:lease-check", '{"version":1,"places":[]}');
  });
  await openReport(page, reportPath(AMERICANO));
  const chip = saveChip(page);
  await expect(chip).toBeEnabled();
  await expect(chip).toHaveText(en["screen.save.save"]);
  const before = portal.requests.length;
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toHaveText(en["screen.save.saved"]);

  const stored = await storedSaved(page, app);
  const value = stored.value as { version: number; places: Array<Record<string, unknown>> };
  expect(value.places).toHaveLength(1);
  expect(value.places[0]).toMatchObject({ city: AMERICANO.city, placeId: AMERICANO.placeId, address: AMERICANO.address, tradeName: AMERICANO.tradeName });
  for (const key of Object.keys(value.places[0] ?? {})) expect(ALLOWED).toContain(key);
  expect(await page.evaluate(() => window.localStorage.getItem("cdk-saved:lease-check"))).toBe('{"version":1,"places":[]}');
  expect(portal.requests.slice(before).filter((r) => !r.startsWith(new URL(page.url()).origin)), "saving sends nothing").toEqual([]);
  await axeBothThemes(page, axe);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await shootForReview(page, testInfo.project.name, app, "s2-report-actions", theme);
  }

  await page.goto(`/?city=${AMERICANO.city}`);
  await page.locator('main a[href="/saved/"]').click();
  await expect(page).toHaveURL(/\/saved\/$/);
  const row = savedRow(page, AMERICANO.placeId);
  await expect(row.locator("h2")).toHaveText(AMERICANO.tradeName);
  await expect(row).toContainText(AMERICANO.address);
  await expect(row).toContainText("Chicago");
  await expect(row.locator("a")).toHaveAttribute("href", reportPath(AMERICANO));
  await axeBothThemes(page, axe);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await shootForReview(page, testInfo.project.name, app, "s5-saved", theme);
  }

  await row.locator("a").click();
  await expect(page.locator("main h1")).toHaveText(AMERICANO.tradeName, PORTAL);
  await expect(saveChip(page)).toHaveAttribute("aria-pressed", "true");
  await page.goto("/saved/");
  await savedRow(page, AMERICANO.placeId).locator('button[data-action="remove"]').click();
  await expect(page.locator('[data-saved-state="empty"]')).toHaveText(en["screen.saved.empty"], PORTAL);
  await expect(page.locator("main#main")).toBeFocused();
  await axeBothThemes(page, axe);
});

test("saving is not available when the browser blocks storage, and the report still works", async ({ page, axe }) => {
  await blockStorage(page);
  await openReport(page, reportPath(AMERICANO));
  await expect(page.locator("main h1")).toHaveText(AMERICANO.tradeName);
  await expect(saveChip(page)).toHaveCount(0);
  await expect(page.locator("[data-report-actions] [role=status]")).toHaveText(en["notice.savingUnavailable"]);
  await axeBothThemes(page, axe);
  await page.goto("/saved/");
  await expect(page.locator('[data-saved-state="unavailable"]')).toHaveText(en["notice.savingUnavailable"], PORTAL);
});
