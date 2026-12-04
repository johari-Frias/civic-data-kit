/**
 * Inspection Finder: sharing a report (inspection-finder task 14.2, requirement 12.1; kit-ui requirement 26): the
 * share button in the report's top bar offers the share sheet with the report's title and address; without one it
 * copies the address and says "Link copied."; when neither works it shows the address in a field (S12). The address
 * holds only the city and the place. The share sheet and clipboard are stubs, so every browser takes each path.
 */
import { en } from "../../src/messages/en";
import { openReport, shareButton, shared, shootForReview, stubSharing } from "../actions";
import { expect, test } from "../fixtures";
import type { Theme } from "../screens";
import { AMERICANO, axeBothThemes, if4Problems, reportPath } from "./journey";

test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

function expectReportAddress(url: string, origin: string): void {
  const parsed = new URL(url);
  expect(parsed.origin).toBe(origin);
  expect(`${parsed.pathname}${parsed.search}`).toBe(reportPath(AMERICANO));
  expect([...parsed.searchParams.keys()]).toEqual(["city", "place"]);
  expect(parsed.hash).toBe("");
}

test("with a share sheet: the sheet gets the report's title and address", async ({ page, baseURL }) => {
  await stubSharing(page, "sheet");
  await openReport(page, reportPath(AMERICANO));
  await shareButton(page).click();
  await expect.poll(async () => (await shared(page)).shared.length).toBe(1);
  const [data] = (await shared(page)).shared as Array<{ title: string; url: string }>;
  expect(data?.title).toBe(await page.title());
  expect(data?.title.startsWith(AMERICANO.tradeName)).toBe(true);
  expectReportAddress(data?.url ?? "", new URL(baseURL ?? "").origin);
  expect((await shared(page)).copied).toEqual([]);
});

test("without a share sheet: the address is copied and the page says so", async ({ page, axe, app, baseURL }, testInfo) => {
  await stubSharing(page, "clipboard");
  await openReport(page, reportPath(AMERICANO));
  await shareButton(page).click();
  await expect(page.locator('header + div [role="status"]').first()).toHaveText(en["notice.linkCopied"]);
  const { copied } = await shared(page);
  expect(copied).toHaveLength(1);
  expectReportAddress(copied[0] ?? "", new URL(baseURL ?? "").origin);
  await axeBothThemes(page, axe);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await shootForReview(page, testInfo.project.name, app, "s12-link-copied", theme);
  }
});

test("when neither works: the address is shown in a field, selected, to copy by hand", async ({ page, axe, baseURL }) => {
  await stubSharing(page, "neither");
  await openReport(page, reportPath(AMERICANO));
  await shareButton(page).click();
  const field = page.locator('[data-share="field"] input');
  await expect(field).toBeFocused();
  await expect(page.locator('[data-share="field"] label')).toHaveText(en["screen.share.copyLabel"]);
  expectReportAddress(await field.inputValue(), new URL(baseURL ?? "").origin);
  await axeBothThemes(page, axe);
});
