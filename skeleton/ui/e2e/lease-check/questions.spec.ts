/**
 * Lease Check questions (lease-check task 12.3, requirements 5.1, 9.1 and 9.3; design-system requirement 19): the
 * "Ask the landlord" card after the records and before the sources, a numbered list of core's questions in the app's
 * wording, each a link to exactly the records behind it. Opening a link shows those records and no others (S11), and
 * each record shown fits its rule (decision 002): open for the three open rules, high severity for `open-serious`, more
 * than a year old for `open-over-a-year`, within three years for `repeated-category`, a complaint within the last year
 * for `recent-complaints`, and as many records as the question counts. A building with no records has no card (9.5).
 * Checked with axe in both colour schemes. Property LC4: every portal request reads a Lease Check dataset.
 *
 * New York and Chicago replay the recordings of the report journeys (task 3.2), so no journey here records anything.
 * Tests tagged @replay check the exact questions of those recordings, with the clock fixed to their recording time.
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { leaseMessages as lc, notLeaseCheckData, PLACES, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };
const DAY = 86_400_000;
type Plural = Record<string, string>;
const WORDING = lc.parts?.questions as Record<string, string | Plural>;
const HEADING = WORDING.heading as string;
const RULES = ["open-serious", "open-other", "open-over-a-year", "repeated-category", "recent-complaints"] as const;
type Rule = (typeof RULES)[number];

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  const origin = new URL(baseURL ?? "http://invalid").origin;
  expect(notLeaseCheckData(portal.requests, origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

const card = (page: Page) => page.locator('[data-part="questions"]');
const items = (page: Page) => card(page).locator("ol > li");

async function openReport(page: Page, place: { city: string; placeId: string }): Promise<void> {
  await page.goto(reportPath(place));
  await expect(page.locator("main")).toContainText(en["screen.report.shown"], PORTAL);
}

async function axeBothThemes(page: Page, axe: () => Promise<void>): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await axe();
  }
}

/** Each form of each rule's wording as a pattern, so a shown question names its rule and gives back its numbers. */
const PATTERNS: Array<{ rule: Rule; re: RegExp }> = RULES.flatMap((rule) => {
  const text = WORDING[rule] as string | Plural;
  const forms = typeof text === "string" ? [text] : Object.values(text);
  return forms.map((form) => {
    const source = form
      .split(/(\{[a-zA-Z]+\})/)
      .map((piece) => (piece === "{count}" ? "(?<count>[\\d,]+)" : piece === "{oldestYear}" ? "(?<oldestYear>\\d{4})" : piece === "{category}" ? "(?<category>.+)" : piece.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
      .join("");
    return { rule, re: new RegExp(`^${source}$`) };
  });
});

function ruleOf(text: string): { rule: Rule; count: number; oldestYear?: number } {
  for (const { rule, re } of PATTERNS) {
    const m = re.exec(text);
    if (m?.groups !== undefined) {
      const out: { rule: Rule; count: number; oldestYear?: number } = { rule, count: Number((m.groups.count ?? "").replaceAll(",", "")) };
      if (m.groups.oldestYear !== undefined) out.oldestYear = Number(m.groups.oldestYear);
      return out;
    }
  }
  throw new Error(`The question "${text}" is not worded with any rule's text, or a placeholder is left in it.`);
}

/** The record IDs a `#records=` link names: base64url of UTF-8 JSON. */
function idsOf(href: string): string[] {
  expect(href).toMatch(/^#records=[A-Za-z0-9_-]+$/);
  const ids = JSON.parse(Buffer.from(href.slice("#records=".length), "base64url").toString("utf8")) as unknown;
  expect(Array.isArray(ids) && ids.every((id) => typeof id === "string")).toBe(true);
  return ids as string[];
}

/** The checks that hold on any data. Returns the questions' texts. */
async function expectQuestions(page: Page, place: { city: string; placeId: string }): Promise<string[]> {
  await expect(card(page)).toHaveCount(1);
  await expect(card(page).locator("h2")).toHaveText(HEADING);
  // After the open records and before the sources (requirement 5.1).
  const order = await page.locator("main h2").allTextContents();
  const at = (text: string | undefined): number => order.findIndex((t) => t.trim() === text);
  const positions = [at(lc.report.openHeading), at(HEADING), at(en["screen.sources.heading"])];
  expect(positions.every((p) => p >= 0), `headings found: ${order.join(" | ")}`).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);

  const count = await items(page).count();
  expect(count).toBeGreaterThan(0);
  const texts = (await items(page).locator("a").allTextContents()).map((t) => t.trim());
  expect(texts).toHaveLength(count);
  // The bubbles number the list in order; the list's own numbering is what screen readers say.
  expect(await items(page).locator(':scope > [aria-hidden="true"]').allTextContents()).toEqual(texts.map((_, i) => String(i + 1)));
  const hrefs = await items(page).locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  const now = await page.evaluate(() => Date.now());

  for (const [i, text] of texts.entries()) {
    const { rule, count: n, oldestYear } = ruleOf(text);
    const ids = idsOf(hrefs[i] as string);
    expect(ids, `question ${i + 1} counts its records`).toHaveLength(n);
    // Open the link: the records part shows exactly those records (S11).
    await page.goto(`${reportPath(place)}${hrefs[i] as string}`);
    await expect(page.locator("main")).toContainText(en["screen.report.shown"], PORTAL);
    const rows = page.locator('[data-part="records"] [data-record]');
    await expect(page.locator('[data-part="records"] [data-focused] p[role="status"]')).toHaveText((n === 1 ? en["screen.focused.showing"].one : en["screen.focused.showing"].other).replace("{count}", String(n)));
    expect(new Set(await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-record") ?? "")))).toEqual(new Set(ids));
    await expect(rows).toHaveCount(n);
    const dates = await rows.locator("time").evaluateAll((els) => els.map((e) => Date.parse(`${e.getAttribute("datetime") ?? ""}T12:00:00Z`)));
    const statuses = (await rows.locator(":scope > div:first-child > :first-child").allTextContents()).map((t) => t.trim());
    if (rule !== "repeated-category" && rule !== "recent-complaints") expect(statuses.every((s) => s === en["status.open"])).toBe(true);
    if (rule === "open-serious") for (const row of await rows.all()) await expect(row.locator(":scope > div:first-child")).toContainText(en["severity.high"]);
    if (rule === "open-over-a-year") {
      expect(dates.every((d) => now - d > 364 * DAY)).toBe(true);
      expect(Math.min(...dates.map((d) => new Date(d).getUTCFullYear()))).toBe(oldestYear);
    }
    if (rule === "repeated-category") expect(dates.every((d) => now - d <= 1096 * DAY)).toBe(true);
    if (rule === "recent-complaints") expect(dates.every((d) => now - d <= 366 * DAY)).toBe(true);
  }
  return texts;
}

test.describe("New York", () => {
  test.use({ journey: "report-a-building-with-open-and-closed-records-in-both-datasets" });

  test("the questions are worded for their rules and link to exactly their records", async ({ page, axe }) => {
    await openReport(page, PLACES.nycBoth);
    await expect(page.locator("main h1")).toHaveText(PLACES.nycBoth.address);
    await expectQuestions(page, PLACES.nycBoth);
    await openReport(page, PLACES.nycBoth);
    await axeBothThemes(page, axe);
  });

  test("the recorded questions @replay", async ({ page }) => {
    await openReport(page, PLACES.nycBoth);
    expect(await expectQuestions(page, PLACES.nycBoth)).toEqual(REPLAYED.nyc);
  });

  test("a question link is reached with the keyboard and opens its records", async ({ page }) => {
    await openReport(page, PLACES.nycBoth);
    const link = items(page).first().locator("a");
    const ids = idsOf((await link.getAttribute("href")) ?? "");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-part="records"] [data-record]')).toHaveCount(ids.length);
    await expect(page.locator('[data-part="records"] h2')).toBeFocused();
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago" });

  test("the questions are worded for their rules and link to exactly their records", async ({ page, axe }) => {
    await openReport(page, PLACES.chicago);
    await expect(page.locator("main h1")).toHaveText(PLACES.chicago.address);
    await expectQuestions(page, PLACES.chicago);
    await openReport(page, PLACES.chicago);
    await axeBothThemes(page, axe);
  });

  test("the recorded questions @replay", async ({ page }) => {
    await openReport(page, PLACES.chicago);
    expect(await expectQuestions(page, PLACES.chicago)).toEqual(REPLAYED.chicago);
  });
});

test.describe("no records", () => {
  test.use({ journey: "states-no-records-found-the-fixed-sentence-with-the-dataset-listed" });

  test("a building with no records has no questions card", async ({ page }) => {
    await page.goto(reportPath(PLACES.chicagoNone));
    await expect(page.locator("main")).toContainText(en["empty.none"], PORTAL);
    await expect(card(page)).toHaveCount(0);
  });
});

/** The questions of the recordings, with the clock at their recording time. */
const REPLAYED: { nyc: string[]; chicago: string[] } = {
  nyc: [
    "The city lists 3 open records that are not marked serious. Which of them have been fixed?",
    "The city lists 2 open records that are more than a year old, the oldest from 1985. What is the plan for them?",
    "The city received 3 complaints about this building in the last year. What were they about, and were they resolved?",
  ],
  chicago: [
    "The city lists 5 open records that are not marked serious. Which of them have been fixed?",
    "The city lists 5 open records that are more than a year old, the oldest from 2009. What is the plan for them?",
  ],
};
