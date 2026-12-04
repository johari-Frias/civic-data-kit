/**
 * Inspection history (inspection-finder task 11.3, requirements 9.1 and 9.2, design F5): under "Inspection history",
 * after the serious violations and before the full list, one item per inspection date, newest first, each with its
 * date, the results and grades the city published that day, unchanged, "{count} records" and the link to the official
 * record. The items' counts add up to the records listed, and the timeline is an ordered list of dated items for
 * screen readers. With no records there is no history. Checked with axe in both colour schemes. Every portal request
 * reads an Inspection Finder dataset (property IF4).
 *
 * New York and Chicago replay the recordings of the report journeys (task 3.2); Austin reads its saved snapshot with
 * the portal failing, so no journey here records anything. Tests tagged @replay check exact recorded values.
 */
import type { Locator, Page } from "@playwright/test";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AFTER_AUSTIN_SNAPSHOT, AMERICANO, axeBothThemes, BUFFET, if4Problems, NAPKIN, NO_ROWS, reportPath, templateRe } from "./journey";

const DATA_WAIT = { timeout: 30_000 };
const HEADING = messages.parts?.history?.heading as string;

test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const history = (page: Page): Locator => page.locator('[data-part="timeline-history"] section');

async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  await page.goto(reportPath(place));
  await expect(page.getByRole("status").filter({ hasText: en["screen.report.shown"] })).toHaveCount(1, DATA_WAIT);
}

interface Item {
  date: string;
  texts: string[];
  grades: string[];
  count: number;
  href: string;
}

/** The checks that hold on any data, for a business with records. Returns the items as shown. */
async function expectHistory(page: Page): Promise<Item[]> {
  const card = history(page);
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("heading", { level: 2 })).toHaveText(HEADING);
  // An ordered list of dated items (requirement 9.2).
  const list = card.getByRole("list");
  await expect(list).toHaveCount(1);
  expect(await list.evaluate((el) => el.tagName)).toBe("OL");
  const gradePrefix = en["latest.grade"].replace("{grade}", "");
  const items: Item[] = await list.locator(":scope > li").evaluateAll((els, prefix) =>
    els.map((li) => ({
      date: li.querySelector("time")?.getAttribute("datetime") ?? "",
      texts: [...li.querySelectorAll(":scope > p")].map((p) => p.textContent ?? ""),
      grades: [...li.querySelectorAll("span.rounded-pill")].map((s) => (s.textContent ?? "").slice(prefix.length)),
      count: Number(/^(\d+) records?$/.exec([...li.querySelectorAll("span")].map((s) => s.textContent ?? "").find((t) => /^\d+ records?$/.test(t)) ?? "")?.[1] ?? Number.NaN),
      href: li.querySelector("a")?.getAttribute("href") ?? "",
    })),
    gradePrefix,
  );
  for (const pill of await list.locator("span.rounded-pill").allTextContents()) expect(pill).toMatch(templateRe(en["latest.grade"]));

  // One item per date of the full list, newest first; the counts add up to the records listed (requirement 9.1).
  const listed = await page.locator('[data-part="records"] [data-record] time').evaluateAll((els) => els.map((e) => e.getAttribute("datetime") ?? ""));
  expect(items.map((i) => i.date)).toEqual([...new Set(listed)].sort().reverse());
  for (const item of items) expect(item.count).toBe(listed.filter((d) => d === item.date).length);
  expect(items.reduce((sum, i) => sum + i.count, 0)).toBe(listed.length);
  for (const item of items) expect(item.href).toMatch(/^https:\/\//);

  // The newest item shows what the latest inspection card shows (the same date, results and grades).
  const latest = page.locator('[data-part="latest-inspection"] section');
  const first = items[0] as Item;
  expect(first.date).toBe(await latest.locator("time").first().getAttribute("datetime"));
  expect(first.texts).toEqual((await latest.locator("[data-result]").allTextContents()).map((t) => t.trim()));
  expect(first.grades).toEqual((await latest.locator("[data-grade]").allTextContents()).map((t) => t.slice(gradePrefix.length)));

  // After the serious violations, before the full list (requirement 6.1).
  const order = await page.locator("main h1, main h2").allTextContents();
  const at = (text: string | undefined): number => order.findIndex((t) => t.trim() === text);
  const positions = [at(messages.parts?.serious?.heading as string), at(HEADING), at(messages.report.allHeading)];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  return items;
}

test.describe("New York", () => {
  test.use({ journey: "report-new-york-the-recorded-report-has-10-records-replay" });

  test("one item per inspection date, newest first, with the city's results and grades", async ({ page, axe }) => {
    await openReport(page, NAPKIN);
    await expectHistory(page);
    await axeBothThemes(page, axe);
  });

  test("the recorded inspection history @replay", async ({ page }) => {
    await openReport(page, NAPKIN);
    const items = await expectHistory(page);
    expect(items[0]).toMatchObject({ date: "2026-01-22", texts: ["Violations were cited in the following area(s)."], grades: ["A"], count: 2 });
    expect(items.reduce((sum, i) => sum + i.count, 0)).toBe(10);
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay" });

  test("one item per inspection date, with the result as published and no grade", async ({ page, axe }) => {
    await openReport(page, AMERICANO);
    const items = await expectHistory(page);
    for (const item of items) expect(item.grades).toEqual([]);
    await axeBothThemes(page, axe);
  });

  test("the recorded inspection history @replay", async ({ page }) => {
    await openReport(page, AMERICANO);
    const items = await expectHistory(page);
    expect(items[0]).toMatchObject({ date: "2026-11-30", texts: ["Pass w/ Conditions"], grades: [] });
  });
});

test.describe("Austin, from its saved snapshot", () => {
  test.use({ fault: "abort", fixedTime: AFTER_AUSTIN_SNAPSHOT });

  test("one item per inspection date, with the city's score category as published", async ({ page, axe }) => {
    await openReport(page, BUFFET);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(BUFFET.tradeName);
    const items = await expectHistory(page);
    // Austin publishes no result, and its glossary entries are not reviewed, so an item shows its date, its grade,
    // its count and its link, and no text.
    for (const item of items) expect(item.texts).toEqual([]);
    expect(items.flatMap((i) => i.grades).length).toBeGreaterThan(0);
    await axeBothThemes(page, axe);
  });
});

test.describe("no records", () => {
  test.use({ journey: "states-no-records-found-the-report-says-so-and-that-this-does-not-prove-there-are-no-problems" });

  test("a business with no records has no inspection history", async ({ page }) => {
    await page.goto(reportPath(NO_ROWS));
    await expect(page.getByText(en["empty.none"])).toBeVisible(DATA_WAIT);
    await expect(page.locator('[data-part="timeline-history"]')).toHaveCount(0);
    await expect(page.getByRole("heading", { name: HEADING })).toHaveCount(0);
  });
});
