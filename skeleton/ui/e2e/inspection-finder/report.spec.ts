/**
 * The business report (inspection-finder task 3.2, requirements 3.2, 6.2 to 6.5, 18.2 and 18.7): the title
 * "Inspection check", the trade name as the page's heading with the address below it, the open, closed and other
 * counts and that they equal the records listed, the most recent record date, every record linked to its official
 * record, the freshness badge, the full list under "All records" and the sources, in New York and Chicago. Every portal
 * request reads an Inspection Finder dataset (property IF4).
 *
 * Tests tagged @replay check the exact values of the recorded answers (task 2.2's evidence in docs/kiro-log.md); the
 * others hold on any data, so they also run with `pnpm test:e2e:live`.
 */
import type { Locator, Page } from "@playwright/test";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AMERICANO, axeBothThemes, if4Problems, NAPKIN, nycRecordUrl, reportPath, templateRe } from "./journey";

/** Waits for portal data on the live portals too. */
const DATA_WAIT = { timeout: 30_000 };

// The live portals can take many seconds to answer (a Chicago name search about 8 s), so each test may take 90 s.
test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

/** The number at the start of a count pill, such as "10 other status". */
function countOf(text: string): number {
  const match = /^\s*([\d,]+)/.exec(text);
  if (match === null) throw new Error(`the pill ${JSON.stringify(text)} starts with no number`);
  return Number((match[1] as string).replaceAll(",", ""));
}

/**
 * The sources card, found by its address on the page rather than by its accessible name: in Playwright 1.65's Firefox,
 * reading the name of an element with aria-labelledby and then running axe crashes the page (microsoft/playwright#43967).
 */
const sourcesCard = (page: Page): Locator => page.locator("section#sources");

/** Opens a report and waits until it is shown. */
async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  await page.goto(reportPath(place));
  await expect(page.getByRole("status").filter({ hasText: en["screen.report.shown"] })).toHaveCount(1, DATA_WAIT);
}

/** The checks that hold on any data, for a business with records. */
async function expectReport(page: Page, place: { tradeName: string; address: string }, recordUrl: string): Promise<void> {
  await expect(page.locator("header")).toContainText(messages.report.title);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(place.tradeName);
  await expect(page.getByText(place.address, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(templateRe(en["fresh.loaded"])).first()).toBeVisible();

  // Counts: open and closed always, other when there are any, adding up to the records listed (requirement 6.2).
  const pills = await page.locator("[data-summary-pills] > *").allTextContents();
  expect(pills[0]).toMatch(/ open$/);
  expect(pills[1]).toMatch(/ closed$/);
  const rows = page.locator('[data-part="records"] [data-record]');
  const listed = await rows.count();
  expect(listed).toBeGreaterThan(0);
  expect(pills.map(countOf).reduce((a, b) => a + b, 0), "the counts add up to the records listed").toBe(listed);
  await expect(page.getByRole("heading", { level: 2, name: messages.report.allHeading })).toBeVisible();
  await expect(page.getByText(en["filters.showing"].replace("{shown}", String(listed)).replace("{total}", String(listed)))).toBeVisible();

  // The most recent record date is the newest date in the list, and the supporting sentence names it (requirement 6.3).
  const dates = await rows.locator("time").evaluateAll((els) => els.map((e) => e.getAttribute("datetime") ?? ""));
  const newest = [...dates].sort().at(-1);
  await expect(page.locator('[data-part="summary"] time').first()).toHaveAttribute("datetime", newest ?? "");
  const { sentence, supporting } = messages.report;
  if (typeof sentence === "string" || typeof supporting !== "string") throw new Error("Inspection Finder's sentence has plural forms and its supporting sentence has none");
  await expect(page.locator('[data-part="summary"] h2')).toHaveText(((listed === 1 ? sentence.one : undefined) ?? sentence.other).replace("{count}", listed.toLocaleString("en-US")));
  await expect(page.getByText(templateRe(supporting))).toBeVisible();

  // Every record links to its official record (requirement 6.5).
  const links = await rows.getByRole("link", { name: new RegExp(`^${en["record.seeOfficial"]}`) }).evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(links).toHaveLength(listed);
  expect(new Set(links)).toEqual(new Set([recordUrl]));

  // The sources card names the dataset and links to the city's page for it.
  const sources = sourcesCard(page);
  await expect(sources.getByRole("heading", { level: 2 })).toHaveText(en["screen.sources.heading"]);
  await expect(sources).toBeVisible();
  await expect(sources.getByRole("link", { name: en["screen.sources.cityPage"] })).toHaveAttribute("href", /^https:\/\/data\.cityof(newyork\.us|chicago\.org)\/d\/[a-z0-9]{4}-[a-z0-9]{4}$/);
}

test("New York: the report and its counts match the records listed", async ({ page, axe }) => {
  await openReport(page, NAPKIN);
  await expectReport(page, NAPKIN, nycRecordUrl(NAPKIN.camis));
  await expect(sourcesCard(page).getByText(messages.datasets["restaurant-inspections"] as string, { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(`${NAPKIN.tradeName} · ${messages.report.title} · ${messages.appName}`, DATA_WAIT);
  await axeBothThemes(page, axe);
});

test("New York: the recorded report has 10 records @replay", async ({ page }) => {
  await openReport(page, NAPKIN);
  await expect(page.locator('[data-part="records"] [data-record]')).toHaveCount(10);
  await expect(page.locator("[data-summary-pills] > *")).toHaveText(["0 open", "0 closed", "10 other status"]);
  await expect(page.locator('[data-part="summary"] h2')).toHaveText("The city has 10 inspection records for this place.");
  await expect(page.getByText("The most recent inspection was on January 22, 2026.")).toBeVisible();
  await expect(page.locator('[data-part="summary"] time').first()).toHaveAttribute("datetime", "2026-01-22");
  // The city's own labels beside the shared severity: 4 Critical, 5 Not Critical, 1 Not Applicable.
  await expect(page.locator('[data-severity-row="high"]')).toContainText("City's label: Critical");
  await expect(page.locator('[data-severity-row="high"]')).toContainText("4 other status");
  await expect(page.locator('[data-severity-row="low"]')).toContainText("5 other status");
  await expect(page.locator('[data-severity-row="info"]')).toContainText("1 other status");
});

test("Chicago: the report and its counts match the records listed", async ({ page, axe }) => {
  await openReport(page, AMERICANO);
  await expectReport(page, AMERICANO, "https://data.cityofchicago.org/d/4ijn-s7e5");
  await axeBothThemes(page, axe);
});

test("Chicago: the recorded report has 10 records @replay", async ({ page }) => {
  await openReport(page, AMERICANO);
  await expect(page.locator('[data-part="records"] [data-record]')).toHaveCount(10);
  await expect(page.locator("[data-summary-pills] > *")).toHaveText(["0 open", "0 closed", "10 other status"]);
  await expect(page.getByText("The most recent inspection was on November 30, 2026.")).toBeVisible();
  await expect(page.locator('[data-part="summary"] time').first()).toHaveAttribute("datetime", "2026-11-30");
});

test("the report's parts come in the app's order", async ({ page }) => {
  await openReport(page, NAPKIN);
  const order = await page.locator("main h1, main h2").allTextContents();
  const at = (text: string): number => order.findIndex((t) => t.trim() === text);
  const positions = [at(NAPKIN.tradeName), order.findIndex((t) => t.startsWith("The city has ")), at(messages.report.allHeading), at(en["screen.sources.heading"])];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
});
