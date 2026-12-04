/**
 * Lease Check: printing a report (lease-check task 10.3, requirement 11.3; kit-ui requirement 27; design-system N19):
 * the Print chip asks for the browser's print dialog, and in print media the page holds every record of the report,
 * whatever the filters, each with the address of its official record written out, then the sources with their
 * addresses, the disclaimer and the city's disclaimer and terms, with the date printed and when the data was loaded,
 * and no control. The print dialog is replaced by a counter; print media is emulated.
 */
import { en } from "../../src/messages/en";
import { openReport, printCalls, printChip, shootForReview, stubPrint } from "../actions";
import { expect, test } from "../fixtures";
import { cityTerms, notLeaseCheckData, PLACES, reportPath } from "./data";

test.use({ journey: "report-chicago", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

const PLACE = PLACES.chicago;

test("Print asks for the print dialog, and the printed report holds every record, every source address and the city's terms, and no control", async ({ page, app }, testInfo) => {
  await stubPrint(page);
  await openReport(page, `${reportPath(PLACE)}#all-records`);
  await printChip(page).click();
  expect(await printCalls(page)).toBe(1);

  // Every record of the report, and their official addresses, from the full list on screen.
  const records = page.locator('[data-part="records"] [data-record]');
  const ids = await records.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-record") ?? ""));
  const urls = await records.evaluateAll((rows) => rows.map((row) => row.querySelector("a[href^='https:']")?.getAttribute("href") ?? ""));
  expect(ids.length).toBeGreaterThan(1);
  // Narrow the list on screen with a filter: the printed report still holds every record (27.2).
  const chip = page.locator('[data-record-filters] [data-filter="status"] button').nth(1);
  await chip.click();
  await expect(page.locator('[data-record-filters] p[role="status"]')).not.toHaveText(`Showing ${ids.length} of ${ids.length} records`);

  await page.emulateMedia({ media: "print", colorScheme: "light" });
  const printed = page.locator('[data-print="records"] [data-print-record]');
  await expect(printed).toHaveCount(ids.length);
  expect(await printed.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-print-record") ?? ""))).toEqual(ids);
  for (const [i, url] of urls.entries()) await expect(printed.nth(i).locator("p.print-url")).toHaveText(url);
  await expect(page.locator('[data-part="records"]')).toBeHidden();

  // The header: the app, the place, the date printed and when the data was loaded (27.3).
  const header = page.locator('[data-print="header"]');
  await expect(header).toBeVisible();
  await expect(header).toContainText("Lease Check");
  await expect(header).toContainText(PLACE.address);
  await expect(header).toContainText(en["print.printed"].replace(" {date}", ""));
  await expect(header).toContainText(en["print.loaded"].replace(" {time}", ""));

  // The footer: the disclaimer, the city's disclaimer unchanged, its terms with their address, every source with its address.
  const footer = page.locator('[data-print="footer"]');
  const city = cityTerms("chicago");
  await expect(footer).toContainText(en["footer.disclaimer"]);
  await expect(footer).toContainText(`${en["record.cityWrote"]} ${city.disclaimer}`);
  await expect(footer).toContainText(city.url);
  await expect(footer.locator("[data-print-source]")).toHaveCount(1);
  await expect(footer.locator("[data-print-source] .print-url")).toHaveText([/^https:\/\/data\.cityofchicago\.org\//]);

  // No control prints: the top bar, the actions, the filters, the theme switch and the screen's footer are hidden (27.4).
  await expect(page.locator("button:visible, input:visible, select:visible, textarea:visible, [role=radiogroup]:visible")).toHaveCount(0);
  await expect(page.locator("header")).toBeHidden();
  await expect(page.locator("footer")).toBeHidden();
  await shootForReview(page, testInfo.project.name, app, "print", "light");

  // Back on screen, the printed parts are gone and the report is as it was.
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("[data-print]")).toHaveCount(0);
  await expect(page.locator("header")).toBeVisible();
});
