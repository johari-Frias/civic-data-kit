/**
 * Lease Check: saving a building (lease-check task 10.1, requirement 11.1; kit-ui requirement 12): the Save chip of
 * S2 on the report, the Saved screen at /saved/ (S5) with its row, report link and Remove button, the empty and the
 * unavailable states (S12), kept in this browser only under `cdk-saved:lease-check`, and nothing sent anywhere. The
 * report is Chicago's `PLACES.chicago`, replayed from the "report-chicago" recordings.
 */
import { en } from "../../src/messages/en";
import { blockStorage, openReport, PORTAL, savedRow, saveChip, shootForReview, storedSaved } from "../actions";
import { expect, test } from "../fixtures";
import type { Theme } from "../screens";
import { notLeaseCheckData, openHome, PLACES, reportPath } from "./data";

test.use({ journey: "report-chicago", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

const PLACE = PLACES.chicago;
const ALLOWED = ["address", "city", "match", "placeId", "savedAt", "tradeName"];

test("save a building from its report, see it on the Saved screen, open it and remove it", async ({ page, axe, app, portal }, testInfo) => {
  await openReport(page, reportPath(PLACE));
  const chip = saveChip(page);
  await expect(chip).toBeEnabled();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(chip).toHaveText(en["screen.save.save"]);
  const before = portal.requests.length;

  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toHaveText(en["screen.save.saved"]);
  await expect(chip.locator("svg")).toHaveCount(1);
  // Kept in this browser only, one list for this app, with only the fields of a saved place (12.2, 12.6).
  const stored = await storedSaved(page, app);
  expect(stored.keys.every((k) => k.startsWith("cdk-"))).toBe(true);
  const value = stored.value as { version: number; places: Array<Record<string, unknown>> };
  expect(value.version).toBe(1);
  expect(value.places).toHaveLength(1);
  expect(value.places[0]).toMatchObject({ city: PLACE.city, placeId: PLACE.placeId, address: PLACE.address });
  for (const key of Object.keys(value.places[0] ?? {})) expect(ALLOWED).toContain(key);
  expect(portal.requests.slice(before).filter((r) => !r.startsWith(new URL(page.url()).origin)), "saving sends nothing").toEqual([]);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s2-report-actions", theme);
  }

  // Home links to the Saved screen.
  await openHome(page, `/?city=${PLACE.city}`);
  await expect(page.locator('main a[href="/saved/"]')).toHaveText(en["screen.saved.link"]);
  await page.locator('main a[href="/saved/"]').click();
  await expect(page).toHaveURL(/\/saved\/$/);
  await expect(page.locator("header h1")).toHaveText(en["screen.saved.title"]);
  const row = savedRow(page, PLACE.placeId);
  await expect(row.locator("h2")).toHaveText(PLACE.address);
  await expect(row).toContainText("Chicago");
  await expect(row.locator("time")).toHaveAttribute("datetime", value.places[0]?.savedAt as string);
  await expect(row.locator("a")).toHaveAttribute("href", reportPath(PLACE));
  await expect(row.locator("a")).toHaveAccessibleName(`${en["screen.results.seeReport"]} ${PLACE.address}`);
  await expect(row.locator('button[data-action="remove"]')).toContainText(en["screen.saved.remove"]);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s5-saved", theme);
  }

  // The row opens the report, which still shows the place as saved.
  await row.locator("a").click();
  await expect(page.locator("main h1")).toHaveText(PLACE.address, PORTAL);
  await expect(saveChip(page)).toHaveAttribute("aria-pressed", "true");

  // Remove it: the list is empty, says how to save a place, and focus is not lost (12.3, 12.4).
  await page.goto("/saved/");
  await savedRow(page, PLACE.placeId).locator('button[data-action="remove"]').click();
  await expect(page.locator('[data-saved-state="empty"]')).toHaveText(en["screen.saved.empty"], PORTAL);
  await expect(page.locator("main#main")).toBeFocused();
  expect(((await storedSaved(page, app)).value as { places: unknown[] }).places).toEqual([]);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s5-saved-empty", theme);
  }
});

test("saving is not available when the browser blocks storage, and the report still works", async ({ page, axe, app }, testInfo) => {
  await blockStorage(page);
  await openReport(page, reportPath(PLACE));
  await expect(page.locator("main h1")).toHaveText(PLACE.address);
  await expect(saveChip(page)).toHaveCount(0);
  await expect(page.locator("[data-report-actions] [role=status]")).toHaveText(en["notice.savingUnavailable"]);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s12-saving-unavailable", theme);
  }
  await page.goto("/saved/");
  await expect(page.locator('[data-saved-state="unavailable"]')).toHaveText(en["notice.savingUnavailable"], PORTAL);
  await axe();
});

test("a stored list that fails the checks is reported and left as it was", async ({ page, app }) => {
  await page.addInitScript((key) => window.localStorage.setItem(key, '{"version":1,"places":[{"ownerName":"x"}]}'), `cdk-saved:${app}`);
  await openReport(page, reportPath(PLACE));
  await expect(saveChip(page)).toHaveCount(0);
  await expect(page.locator("[data-report-actions] [role=status]")).toHaveText(en["notice.savingUnavailable"]);
  await page.goto("/saved/");
  await expect(page.locator('[data-saved-state="unavailable"]')).toHaveText(en["notice.savingUnavailable"], PORTAL);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), `cdk-saved:${app}`)).toBe('{"version":1,"places":[{"ownerName":"x"}]}');
});
