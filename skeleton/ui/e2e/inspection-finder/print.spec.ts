/**
 * Inspection Finder: printing a report (inspection-finder task 14.3, requirement 12.2; kit-ui requirement 27; N19):
 * the Print chip asks for the print dialog, and in print media the page holds every record of the business, whatever
 * the filters, each with its official address written out, the sources with their addresses, the disclaimer and the
 * city's terms, with the date printed and when the data was loaded, and no control.
 */
import { en } from "../../src/messages/en";
import { openReport, printCalls, printChip, shootForReview, stubPrint } from "../actions";
import { expect, test } from "../fixtures";
import { AMERICANO, cityOf, if4Problems, reportPath } from "./journey";

test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay", deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

test("Print asks for the print dialog, and the printed report holds every record, every source address and the city's terms, and no control", async ({ page, app }, testInfo) => {
  await stubPrint(page);
  await openReport(page, reportPath(AMERICANO));
  await printChip(page).click();
  expect(await printCalls(page)).toBe(1);

  const records = page.locator('[data-part="records"] [data-record]');
  const ids = await records.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-record") ?? ""));
  const urls = await records.evaluateAll((rows) => rows.map((row) => row.querySelector("a[href^='https:']")?.getAttribute("href") ?? ""));
  expect(ids.length).toBeGreaterThan(1);
  // Narrow the list on screen with the first filter that has a choice: the printed report still holds every record.
  const filters = page.locator("[data-record-filters] [data-filter] button");
  if ((await filters.count()) > 1) await filters.nth(1).click();

  await page.emulateMedia({ media: "print", colorScheme: "light" });
  const printed = page.locator('[data-print="records"] [data-print-record]');
  await expect(printed).toHaveCount(ids.length);
  expect(await printed.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-print-record") ?? ""))).toEqual(ids);
  for (const [i, url] of urls.entries()) await expect(printed.nth(i).locator("p.print-url")).toHaveText(url);
  await expect(page.locator('[data-part="records"]')).toBeHidden();

  const header = page.locator('[data-print="header"]');
  await expect(header).toContainText("Inspection Finder");
  await expect(header).toContainText(AMERICANO.tradeName);
  await expect(header).toContainText(AMERICANO.address);
  await expect(header).toContainText(en["print.printed"].replace(" {date}", ""));
  await expect(header).toContainText(en["print.loaded"].replace(" {time}", ""));

  const footer = page.locator('[data-print="footer"]');
  const city = cityOf("chicago");
  await expect(footer).toContainText(en["footer.disclaimer"]);
  await expect(footer).toContainText(`${en["record.cityWrote"]} ${city.terms.disclaimer}`);
  await expect(footer).toContainText(city.terms.url);
  await expect(footer.locator("[data-print-source] .print-url")).toHaveText([/^https:\/\/data\.cityofchicago\.org\//]);

  await expect(page.locator("button:visible, input:visible, select:visible, textarea:visible, [role=radiogroup]:visible")).toHaveCount(0);
  await expect(page.locator("header")).toBeHidden();
  await expect(page.locator("footer")).toBeHidden();
  await shootForReview(page, testInfo.project.name, app, "print", "light");

  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("[data-print]")).toHaveCount(0);
});
