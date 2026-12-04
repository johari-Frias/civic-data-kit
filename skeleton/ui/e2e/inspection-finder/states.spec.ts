/**
 * The report's states (inspection-finder task 4.1, requirement 18.3): loading, no records found, incomplete, the portal
 * not responding with the snapshot, stale data, offline and link not found, each checked with axe in both colour
 * schemes. Faults come from the harness (`fault: "hold"` and `"abort"`, `portal.setOffline`); stale data is the
 * recorded answer read 30 days after it was recorded. Every portal request reads an Inspection Finder dataset (IF4).
 *
 * The no-records journey is the `camis` of task 2.2 that has no rows. The incomplete journey is a business the
 * snapshot does not hold, with the portal failing. The snapshot journey is a business the snapshot holds.
 */
import type { Page } from "@playwright/test";
import messages from "../../../../apps/inspection-finder/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { axeBothThemes, if4Problems, NAPKIN, NO_ROWS, PIZZA, portalRequests, reportPath, templateRe } from "./journey";

const DATA_WAIT = { timeout: 30_000 };
/** A day in milliseconds. */
const DAY = 86_400_000;
/** The clock of the journeys with no recordings: a week after New York's snapshot was taken. */
const AFTER_SNAPSHOT = "2026-12-03T12:00:00.000Z";

// The live portals can take many seconds to answer (a Chicago name search about 8 s), so each test may take 90 s.
test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const shown = (page: Page) => page.getByRole("status").filter({ hasText: en["screen.report.shown"] });

test.describe("with the portal's answers held", () => {
  test.use({ fault: "hold" });

  test("loading: the report says it is loading until the answers come", async ({ page, portal, axe }) => {
    await page.goto(reportPath(NAPKIN));
    await expect(page.getByText(en["loading.message"])).toBeVisible();
    await expect(page.locator("[data-summary-pills]")).toHaveCount(0);
    await axeBothThemes(page, axe);
    portal.release();
    await expect(shown(page)).toHaveCount(1, DATA_WAIT);
    await expect(page.getByText(en["loading.message"])).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName);
  });
});

test("no records found: the report says so, and that this does not prove there are no problems", async ({ page, axe }) => {
  await page.goto(reportPath(NO_ROWS));
  await expect(page.getByText(en["empty.none"])).toBeVisible(DATA_WAIT);
  await expect(page.getByText(en["empty.searched"])).toBeVisible();
  await expect(page.getByText(new RegExp(`^${messages.datasets["restaurant-inspections"] as string}, loaded `))).toBeVisible();
  await expect(page.locator("[data-summary-pills]")).toHaveCount(0);
  await expect(page.locator("[data-record]")).toHaveCount(0);
  await axeBothThemes(page, axe);
});

test.describe("with the portal not answering", () => {
  test.use({ fault: "abort", fixedTime: AFTER_SNAPSHOT });

  test("portal not responding: a business the snapshot holds is shown from it, with its date", async ({ page, axe }) => {
    await page.goto(reportPath(NAPKIN));
    await expect(page.getByText(en["notice.snapshot.title"])).toBeVisible(DATA_WAIT);
    await expect(page.getByText(templateRe(en["notice.snapshot.body"]))).toBeVisible();
    await expect(page.getByText(templateRe(en["fresh.snapshot"])).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName);
    await expect(page.locator('[data-part="records"] [data-record]').first()).toBeVisible();
    await axeBothThemes(page, axe);
  });

  test("incomplete: a business the snapshot does not hold is never called empty", async ({ page, axe }) => {
    await page.goto(reportPath(PIZZA));
    await expect(page.getByText(en["empty.incomplete.title"])).toBeVisible(DATA_WAIT);
    await expect(page.getByText(en["empty.incomplete.body"])).toBeVisible();
    await expect(page.getByText(en["empty.datasetFailed"].replace("{dataset}", messages.datasets["restaurant-inspections"] as string))).toBeVisible();
    await expect(page.getByText(en["empty.none"])).toHaveCount(0);
    await axeBothThemes(page, axe);
  });
});

test("stale data: read 30 days after the city updated it, the report says it may be out of date", async ({ page, portal, axe }) => {
  const now = portal.fixedAt === undefined ? Date.now() : Date.parse(portal.fixedAt);
  await page.clock.setFixedTime(new Date(now + 30 * DAY));
  await page.goto(reportPath(NAPKIN));
  await expect(shown(page)).toHaveCount(1, DATA_WAIT);
  await expect(page.getByText(en["notice.stale.title"])).toBeVisible();
  await expect(page.getByText(/It may be out of date\.$/).first()).toBeVisible();
  await axeBothThemes(page, axe);
});

test("offline: the report keeps what was loaded and says the browser is offline", async ({ page, portal, axe }) => {
  await page.goto(reportPath(NAPKIN));
  await expect(shown(page)).toHaveCount(1, DATA_WAIT);
  await portal.setOffline(true);
  await expect(page.getByText(en["notice.offline.title"])).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName);
  await expect(page.locator('[data-part="records"] [data-record]').first()).toBeVisible();
  await axeBothThemes(page, axe);
  await portal.setOffline(false);
  await expect(page.getByText(en["notice.offline.title"])).toHaveCount(0);
});

test("link not found: a report address that names no place of the app makes no request", async ({ page, portal, axe }) => {
  for (const search of ["?city=nyc&place=nonsense", "?city=paris&place=nyc%3Acamis%3A41460077", "?city=nyc", "?city=nyc&place=nyc%3Acamis%3A41460077&q=pizza"]) {
    await page.goto(`/report/${search}`);
    await expect(page.getByRole("heading", { name: en["screen.notFound.title"] }), search).toBeVisible();
    await expect(page.getByRole("link", { name: en["screen.notFound.action"] })).toHaveAttribute("href", /^\/(\?city=nyc)?$/);
  }
  await axeBothThemes(page, axe);
  expect(portalRequests(portal.requests), "requests to a portal").toEqual([]);
});
