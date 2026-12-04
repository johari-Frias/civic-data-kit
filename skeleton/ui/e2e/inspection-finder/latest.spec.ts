/**
 * The latest inspection (inspection-finder task 9.4, requirements 6.1 and 7.1 to 7.4): after the address card and
 * before the plain sentence, the card "Latest inspection" shows the date of the newest records, "Result as the city
 * published it:" with every result the city published that day, one "Grade: {grade}" pill for each grade the city
 * published, the freshness line and the link to the official record, and nothing else: no score, rank or verdict.
 * With no records there is no card. Checked with axe in both colour schemes. Every portal request reads an
 * Inspection Finder dataset (property IF4).
 *
 * The journeys replay the recordings of the report and states journeys (task 3.2 and 4.1), which read the same
 * requests. Tests tagged @replay check the exact values of those recordings; the others hold on any data, so they
 * also run with `pnpm test:e2e:live`.
 */
import type { Locator, Page } from "@playwright/test";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AMERICANO, axeBothThemes, if4Problems, NAPKIN, NO_ROWS, nycRecordUrl, reportPath, templateRe } from "./journey";

/** Waits for portal data on the live portals too. */
const DATA_WAIT = { timeout: 30_000 };

test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const latestCard = (page: Page): Locator => page.locator('[data-part="latest-inspection"] section');

async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  await page.goto(reportPath(place));
  await expect(page.getByRole("status").filter({ hasText: en["screen.report.shown"] })).toHaveCount(1, DATA_WAIT);
}

/** The card's text once the parts the design names are taken out: empty when the card shows nothing else. */
function otherText(card: Locator, resultLabel: string): Promise<string> {
  return card.evaluate((section, label) => {
    const copy = section.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("h2, time, [data-result], [data-grade], a, .sr-only").forEach((el) => el.remove());
    copy.querySelectorAll("p").forEach((p) => {
      if (p.textContent?.trim() === label) p.remove();
    });
    return (copy.textContent ?? "").trim();
  }, resultLabel);
}

/** The checks that hold on any data, for a business with records. Returns what the card shows. */
async function expectLatest(page: Page, place: { tradeName: string }, recordUrl: string): Promise<{ date: string; results: string[]; grades: string[] }> {
  const card = latestCard(page);
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("heading", { level: 2 })).toHaveText(en["latest.heading"]);

  // The date is the newest date in the full record list (requirement 7.1).
  const listed = await page.locator('[data-part="records"] [data-record] time').evaluateAll((els) => els.map((e) => e.getAttribute("datetime") ?? ""));
  const date = (await card.locator("time").first().getAttribute("datetime")) ?? "";
  expect(date).toBe([...listed].sort().at(-1));

  // Results under their label, one pill per grade, each pill "Grade: {grade}" (requirement 7.2).
  const results = (await card.locator("[data-result]").allTextContents()).map((t) => t.trim());
  const pills = await card.locator("[data-grade]").allTextContents();
  await expect(card.getByText(en["latest.resultLabel"], { exact: true })).toHaveCount(results.length > 0 ? 1 : 0);
  for (const pill of pills) expect(pill).toMatch(templateRe(en["latest.grade"]));
  const prefix = en["latest.grade"].replace("{grade}", "");
  const grades = pills.map((p) => p.slice(prefix.length));

  // The freshness line and the official record (requirement 7.3), and nothing else: no score, rank or verdict (7.4).
  await expect(card.getByText(templateRe(en["fresh.loaded"])).first()).toBeVisible();
  await expect(card.getByRole("link", { name: new RegExp(`^${en["record.seeOfficial"]}`) })).toHaveAttribute("href", recordUrl);
  expect(await otherText(card, en["latest.resultLabel"])).toBe("");

  // After the address card, before the plain sentence (requirement 6.1).
  const order = await page.locator("main h1, main h2").allTextContents();
  const at = (text: string): number => order.findIndex((t) => t.trim() === text);
  const positions = [at(place.tradeName), at(en["latest.heading"]), order.findIndex((t) => t.startsWith("The city has ")), at(messages.report.allHeading)];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  return { date, results, grades };
}

test.describe("New York", () => {
  test.use({ journey: "report-new-york-the-recorded-report-has-10-records-replay" });

  test("the latest inspection shows the city's result and grade for the newest date", async ({ page, axe }) => {
    await openReport(page, NAPKIN);
    await expectLatest(page, NAPKIN, nycRecordUrl(NAPKIN.camis));
    await axeBothThemes(page, axe);
  });

  test("the recorded latest inspection @replay", async ({ page }) => {
    await openReport(page, NAPKIN);
    // The two records of 22 January 2026 both carry the action "Violations were cited in the following area(s)." and grade A.
    expect(await expectLatest(page, NAPKIN, nycRecordUrl(NAPKIN.camis))).toEqual({ date: "2026-01-22", results: ["Violations were cited in the following area(s)."], grades: ["A"] });
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay" });

  test("the latest inspection shows the city's result for the newest date", async ({ page, axe }) => {
    await openReport(page, AMERICANO);
    await expectLatest(page, AMERICANO, "https://data.cityofchicago.org/d/4ijn-s7e5");
    await axeBothThemes(page, axe);
  });

  test("the recorded latest inspection, with no grade @replay", async ({ page }) => {
    await openReport(page, AMERICANO);
    // Chicago publishes `results` and no grade; the record of 30 November 2026 reads "Pass w/ Conditions".
    expect(await expectLatest(page, AMERICANO, "https://data.cityofchicago.org/d/4ijn-s7e5")).toEqual({ date: "2026-11-30", results: ["Pass w/ Conditions"], grades: [] });
    await expect(latestCard(page).locator("[data-grade]")).toHaveCount(0);
  });
});

test.describe("no records", () => {
  test.use({ journey: "states-no-records-found-the-report-says-so-and-that-this-does-not-prove-there-are-no-problems" });

  test("a business with no records has no latest inspection card", async ({ page }) => {
    await page.goto(reportPath(NO_ROWS));
    await expect(page.getByText(en["empty.none"])).toBeVisible(DATA_WAIT);
    await expect(page.locator('[data-part="latest-inspection"]')).toHaveCount(0);
    await expect(page.getByRole("heading", { name: en["latest.heading"] })).toHaveCount(0);
  });
});
