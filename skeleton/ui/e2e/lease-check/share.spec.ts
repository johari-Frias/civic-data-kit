/**
 * Lease Check: sharing a report (lease-check task 10.2, requirement 11.2; kit-ui requirement 26): the share button in
 * the report's top bar offers the device's share sheet with the report's title and address; without one it copies the
 * address and says "Link copied."; when neither works it shows the address in a field to copy by hand (S12). The
 * address shared is the report address on the app's origin, with no other parameter. The browser's share sheet and
 * clipboard are replaced by stubs, so every browser takes each path.
 */
import { en } from "../../src/messages/en";
import { openReport, shareButton, shared, shootForReview, stubSharing } from "../actions";
import { expect, test } from "../fixtures";
import type { Theme } from "../screens";
import { notLeaseCheckData, PLACES, reportPath } from "./data";

test.use({ journey: "report-chicago", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

const PLACE = PLACES.chicago;

/** The report address on the page's origin, holding only the city and the place (26.1, 26.6). */
function expectReportAddress(url: string, origin: string): void {
  const parsed = new URL(url);
  expect(parsed.origin).toBe(origin);
  expect(`${parsed.pathname}${parsed.search}`).toBe(reportPath(PLACE));
  expect([...parsed.searchParams.keys()]).toEqual(["city", "place"]);
  expect(parsed.hash).toBe("");
}

test("with a share sheet: the sheet gets the report's title and address", async ({ page, baseURL }) => {
  await stubSharing(page, "sheet");
  await openReport(page, `${reportPath(PLACE)}#all-records`);
  await shareButton(page).click();
  await expect.poll(async () => (await shared(page)).shared.length).toBe(1);
  const [data] = (await shared(page)).shared as Array<{ title: string; url: string }>;
  expect(data?.title).toBe(await page.title());
  expect(data?.title.startsWith(PLACE.address)).toBe(true);
  expectReportAddress(data?.url ?? "", new URL(baseURL ?? "").origin);
  expect((await shared(page)).copied).toEqual([]);
  await expect(page.locator('[data-share="field"]')).toHaveCount(0);
});

test("without a share sheet: the address is copied and the page says so", async ({ page, axe, app, baseURL }, testInfo) => {
  await stubSharing(page, "clipboard");
  await openReport(page, reportPath(PLACE));
  await shareButton(page).click();
  // The notices under the top bar (S12): a status message, so screen readers hear it.
  await expect(page.locator('header + div [role="status"]').first()).toHaveText(en["notice.linkCopied"]);
  const { copied } = await shared(page);
  expect(copied).toHaveLength(1);
  expectReportAddress(copied[0] ?? "", new URL(baseURL ?? "").origin);
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s12-link-copied", theme);
  }
});

test("when neither works: the address is shown in a field, selected, to copy by hand", async ({ page, axe, app, baseURL }, testInfo) => {
  await stubSharing(page, "neither");
  await openReport(page, reportPath(PLACE));
  await shareButton(page).click();
  const field = page.locator('[data-share="field"] input');
  await expect(field).toBeVisible();
  await expect(page.locator('[data-share="field"] label')).toHaveText(en["screen.share.copyLabel"]);
  await expect(field).toHaveAttribute("readonly", "");
  await expect(field).toBeFocused();
  expectReportAddress(await field.inputValue(), new URL(baseURL ?? "").origin);
  const selected = await field.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0));
  expect(selected).toBe(await field.inputValue());
  for (const theme of ["light", "dark"] as Theme[]) {
    await page.emulateMedia({ colorScheme: theme });
    await axe();
    await shootForReview(page, testInfo.project.name, app, "s12-copy-field", theme);
  }
});
