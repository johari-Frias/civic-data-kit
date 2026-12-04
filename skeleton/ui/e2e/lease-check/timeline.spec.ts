/**
 * Lease Check timeline (lease-check task 11.1, requirements 5.1 and 5.4; kit-ui requirements 7.8 and 23.5): the
 * "Reports by year" chart after the plain sentence and before the open records. Its numbers equal `summary.byYear`,
 * which counts the building's records by the year of their date, so they are checked against the full record list:
 * one column per year from the first to the last, a year with no record at 0, and the counts adding up to the records
 * listed. The visible columns and the screen-reader table hold the same years and counts. Checked with axe in both
 * colour schemes. Property LC4: every portal request reads a Lease Check dataset.
 *
 * New York and Chicago replay the recordings of the report journeys (task 3.2); Austin reads its saved snapshot with
 * the portal failing, so no journey here records anything. Tests tagged @replay check exact recorded values.
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { leaseMessages as lc, notLeaseCheckData, PLACES, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };
/** Austin, parcel R073954: 8 complaints from 2023 to 2026 in `cities/austin/snapshots/code-complaints.2026-12-04.json`. */
const AUSTIN = { city: "austin", placeId: "austin:parcel:R073954" } as const;

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  const origin = new URL(baseURL ?? "http://invalid").origin;
  expect(notLeaseCheckData(portal.requests, origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  // The full list is shown with #all-records, so the chart can be checked against every record.
  await page.goto(`${reportPath(place)}#all-records`);
  await expect(page.getByRole("status").filter({ hasText: en["screen.report.shown"] })).toHaveCount(1, PORTAL);
}

async function axeBothThemes(page: Page, axe: () => Promise<void>): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await axe();
  }
}

/** The checks that hold on any data. Returns the chart's years and counts. */
async function expectChart(page: Page): Promise<Array<{ year: number; count: number }>> {
  const part = page.locator('[data-part="timeline-years"]');
  await expect(part).toHaveCount(1);
  await expect(part.getByRole("heading", { level: 2 })).toHaveText(en["screen.report.byYear"]);
  const table = await part.locator("table tbody tr").evaluateAll((rows) => rows.map((r) => ({ year: Number(r.querySelector("th")?.textContent), count: Number((r.querySelector("td")?.textContent ?? "").replaceAll(",", "")) })));
  await expect(part.locator("table caption")).toHaveText(en["screen.report.byYear"]);
  const shownYears = (await part.locator("[data-year]").allTextContents()).map(Number);
  const shownCounts = (await part.locator("[data-count]").allTextContents()).map((t) => Number(t.replaceAll(",", "")));
  expect(shownYears).toEqual(table.map((r) => r.year));
  expect(shownCounts).toEqual(table.map((r) => r.count));

  // Equal to the records by year: every year from the first to the last, gaps at 0, adding up to the list.
  const dates = await page.locator('[data-part="records"] [data-record] time').evaluateAll((els) => els.map((e) => e.getAttribute("datetime") ?? ""));
  const years = dates.map((d) => Number(d.slice(0, 4)));
  const first = Math.min(...years);
  const last = Math.max(...years);
  expect(table).toEqual(Array.from({ length: last - first + 1 }, (_, i) => ({ year: first + i, count: years.filter((y) => y === first + i).length })));
  expect(table.reduce((sum, r) => sum + r.count, 0)).toBe(dates.length);

  // After the plain sentence, before the open records (requirement 5.1).
  const order = await page.locator("main h1, main h2").allTextContents();
  const at = (text: string | undefined): number => order.findIndex((t) => t.trim() === text);
  const positions = [order.findIndex((t) => /still open here\.$/.test(t.trim())), at(en["screen.report.byYear"]), at(lc.report.openHeading), at(lc.report.allHeading)];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  return table;
}

test.describe("New York", () => {
  test.use({ journey: "report-a-building-with-open-and-closed-records-in-both-datasets" });

  test("the chart's numbers equal the building's records by year", async ({ page, axe }) => {
    await openReport(page, PLACES.nycBoth);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(PLACES.nycBoth.address);
    await expectChart(page);
    await axeBothThemes(page, axe);
  });

  test("the recorded chart @replay", async ({ page }) => {
    await openReport(page, PLACES.nycBoth);
    const table = await expectChart(page);
    expect(table.length).toBeGreaterThan(0);
    expect(table.reduce((sum, r) => sum + r.count, 0)).toBe(await page.locator('[data-part="records"] [data-record]').count());
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago" });

  test("the chart's numbers equal the building's violations by year", async ({ page, axe }) => {
    await openReport(page, PLACES.chicago);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(PLACES.chicago.address);
    await expectChart(page);
    await axeBothThemes(page, axe);
  });
});

test.describe("Austin, from its saved snapshot", () => {
  test.use({ fault: "abort", fixedTime: "2026-12-05T12:00:00.000Z" });

  test("the chart's numbers equal the building's complaints by year", async ({ page, axe }) => {
    await openReport(page, AUSTIN);
    await expect(page.getByText(en["notice.snapshot.title"])).toBeVisible();
    const table = await expectChart(page);
    expect(table.map((r) => r.year)).toEqual([2023, 2024, 2025, 2026]);
    await axeBothThemes(page, axe);
  });
});

test.describe("no records", () => {
  test.use({ journey: "states-no-records-found-the-fixed-sentence-with-the-dataset-listed" });

  test("a building with no records has no chart", async ({ page }) => {
    await page.goto(reportPath(PLACES.chicagoNone));
    await expect(page.getByText(en["empty.none"])).toBeVisible(PORTAL);
    await expect(page.locator('[data-part="timeline-years"]')).toHaveCount(0);
  });
});
