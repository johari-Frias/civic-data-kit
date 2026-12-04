/**
 * Serious violations (inspection-finder task 10.3, requirements 8.1 to 8.4, design F4): under "Serious violations",
 * after the plain sentence and before the full list, exactly the records whose shared severity is high, newest first,
 * each with its date, the severity tag with the city's own label beside it and the link to its official record. With
 * none in a complete report, the sentence that none of these records are marked as serious by the city; in an
 * incomplete report, no such sentence. Checked with axe in both colour schemes. Every portal request reads an
 * Inspection Finder dataset (property IF4).
 *
 * New York maps `critical_flag` to the shared severity ("Critical" is high). Chicago and Austin publish no severity
 * (mapping rule `none`), so their records are not rated and their serious list is empty: nothing is invented.
 * New York and Chicago replay the recordings of the report journeys (task 3.2); Austin reads its saved snapshot with
 * the portal failing, so no journey here records anything. Tests tagged @replay check exact recorded values.
 */
import type { Locator, Page } from "@playwright/test";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AFTER_AUSTIN_SNAPSHOT, AMERICANO, axeBothThemes, BUFFET, if4Problems, NAPKIN, PIZZA, reportPath, templateRe } from "./journey";

const DATA_WAIT = { timeout: 30_000 };
const HEADING = messages.parts?.serious?.heading as string;
const NONE = messages.parts?.serious?.none as string;
/** The clock of the New York journey with the portal failing: a week after New York's snapshot was taken. */
const AFTER_NYC_SNAPSHOT = "2026-12-03T12:00:00.000Z";

test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const part = (page: Page): Locator => page.locator('[data-part="serious"]');

async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  await page.goto(reportPath(place));
  await expect(page.getByRole("status").filter({ hasText: en["screen.report.shown"] })).toHaveCount(1, DATA_WAIT);
}

/** The rows of a part: id, date, the shared severity word, the city's label and the official link. */
async function rowsOf(page: Page, name: string): Promise<Array<{ id: string; date: string; severity: string; cityLabel: string; href: string }>> {
  return page.locator(`[data-part="${name}"] [data-record]`).evaluateAll((els) =>
    els.map((el) => {
      const tag = el.querySelector("[data-severity-tag]");
      const word = tag?.firstElementChild?.matches("span.rounded-pill") === true ? (tag.firstElementChild.textContent ?? "") : "";
      const label = [...(tag?.children ?? [])].find((c) => !c.matches("span.rounded-pill"))?.textContent ?? "";
      return {
        id: el.getAttribute("data-record") ?? "",
        date: el.querySelector("time")?.getAttribute("datetime") ?? "",
        severity: word.trim(),
        cityLabel: label.trim(),
        href: el.querySelector("a")?.getAttribute("href") ?? "",
      };
    }),
  );
}

/** The checks that hold on any data for a complete report. Returns the serious rows. */
async function expectSerious(page: Page): Promise<Awaited<ReturnType<typeof rowsOf>>> {
  await expect(part(page).getByRole("heading", { level: 2 })).toHaveText(HEADING);
  const serious = await rowsOf(page, "serious");
  const all = await rowsOf(page, "records");
  // Exactly the records the full list tags as high, in the same order (newest first), each once (requirement 8.1).
  const high = all.filter((r) => r.severity === `${en["severity.hidden"]} ${en["severity.high"]}`);
  expect(serious).toEqual(high);
  expect(new Set(serious.map((r) => r.id)).size).toBe(serious.length);
  expect(serious.map((r) => r.date)).toEqual([...serious.map((r) => r.date)].sort().reverse());
  for (const row of serious) {
    expect(row.href).toMatch(/^https:\/\//);
    // The city's own label beside the shared severity (requirement 8.4).
    expect(row.cityLabel).toMatch(templateRe(en["severity.cityLabel"]));
  }
  // The sentence exactly when none is listed (requirement 8.2).
  await expect(part(page).getByText(NONE, { exact: true })).toHaveCount(serious.length === 0 ? 1 : 0);
  // After the plain sentence, before the full list (requirement 6.1).
  const order = await page.locator("main h1, main h2").allTextContents();
  const positions = [order.findIndex((t) => t.startsWith("The city has ")), order.findIndex((t) => t.trim() === HEADING), order.findIndex((t) => t.trim() === messages.report.allHeading)];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  return serious;
}

test.describe("New York", () => {
  test.use({ journey: "report-new-york-the-recorded-report-has-10-records-replay" });

  test("the serious list holds exactly the records the city flagged critical, with the city's label", async ({ page, axe }) => {
    await openReport(page, NAPKIN);
    await expectSerious(page);
    await axeBothThemes(page, axe);
  });

  test("the recorded serious violations @replay", async ({ page }) => {
    await openReport(page, NAPKIN);
    const serious = await expectSerious(page);
    expect(serious.length).toBeGreaterThan(0);
    for (const row of serious) expect(row.cityLabel).toBe(en["severity.cityLabel"].replace("{label}", "Critical"));
    await expect(part(page).getByText(NONE)).toHaveCount(0);
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago-the-recorded-report-has-10-records-replay" });

  test("a city that publishes no severity has no serious record, and the report says none are marked serious", async ({ page, axe }) => {
    await openReport(page, AMERICANO);
    expect(await expectSerious(page)).toEqual([]);
    await expect(part(page).getByText(NONE, { exact: true })).toBeVisible();
    await expect(page.locator('[data-part="records"] [data-severity-tag]')).toHaveCount(0);
    await axeBothThemes(page, axe);
  });
});

test.describe("with the portal not answering", () => {
  test.describe("Austin, from its saved snapshot", () => {
    test.use({ fault: "abort", fixedTime: AFTER_AUSTIN_SNAPSHOT });

    test("Austin publishes no severity: no serious record, and the report says none are marked serious", async ({ page, axe }) => {
      await openReport(page, BUFFET);
      await expect(page.getByText(en["notice.snapshot.title"])).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(BUFFET.tradeName);
      expect(await expectSerious(page)).toEqual([]);
      await expect(part(page).getByText(NONE, { exact: true })).toBeVisible();
      await axeBothThemes(page, axe);
    });
  });

  test.describe("New York", () => {
    test.use({ fault: "abort", fixedTime: AFTER_NYC_SNAPSHOT });

    test("an incomplete report never says that none are marked serious", async ({ page, axe }) => {
      await page.goto(reportPath(PIZZA));
      await expect(page.getByText(en["empty.incomplete.title"])).toBeVisible(DATA_WAIT);
      await expect(part(page)).toHaveCount(0);
      await expect(page.getByText(NONE)).toHaveCount(0);
      await axeBothThemes(page, axe);
    });
  });
});
