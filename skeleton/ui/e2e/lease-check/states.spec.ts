/**
 * Lease Check report states (lease-check task 4.1, requirement 16.3), each with axe: loading, no records found,
 * incomplete, the portal not responding with the snapshot, stale data, offline and link not found. The places are
 * those of task 2.2 (`data.ts`). The states that replay recorded answers use Chicago, whose portal answers every
 * request the live driver makes; New York's portal did not answer its full-table counts while recording (Kiro log,
 * lease-check task 4.1). The states with no portal answer use New York: a building in the snapshots, and a building
 * the snapshots do not hold. Every portal request reads a Lease Check dataset (LC4).
 */
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { notLeaseCheckData, PLACES, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };
const DAY_MS = 86_400_000;
const CHICAGO_NAME = "Chicago violation records";

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** The freshness badge of the address card: the line after the address and the city. */
const badgeOf = (page: import("@playwright/test").Page) => page.locator("main h1 ~ p").last();

test.describe("loading", () => {
  test.use({ fault: "hold" });

  test("the loading state, then the report once the city answers", async ({ page, axe, portal }) => {
    await page.goto(reportPath(PLACES.chicago));
    await expect(page.locator("main")).toContainText(en["loading.message"]);
    await axe();
    portal.release();
    await expect(page.locator("h1")).toHaveText(PLACES.chicago.address, PORTAL);
    await expect(page.locator("main")).not.toContainText(en["loading.message"]);
    await axe();
  });
});

test("no records found: the fixed sentence, with the dataset listed", async ({ page, axe }) => {
  await page.goto(reportPath(PLACES.chicagoNone));
  const empty = page.locator('[data-part="empty"]');
  await expect(empty).toContainText(en["empty.none"], PORTAL);
  await expect(empty).toContainText(en["empty.searched"]);
  await expect(empty).toContainText(CHICAGO_NAME);
  await expect(page.locator("[data-record]")).toHaveCount(0);
  await axe();
});

test.describe("the portal does not answer", () => {
  test.use({ fault: "abort", fixedTime: "2026-11-27T12:00:00.000Z" });

  test("a building in the snapshots: the snapshot, labelled with its date", async ({ page, axe }) => {
    await page.goto(reportPath(PLACES.nycBoth));
    await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address, PORTAL);
    await expect(page.locator("body")).toContainText(en["notice.snapshot.title"]);
    // the badge and the sources name the snapshot's date, 26 November 2026
    await expect(badgeOf(page).locator("time")).toHaveAttribute("datetime", /^2026-11-26T/);
    await expect(badgeOf(page)).toContainText(/^Snapshot from /);
    await expect(page.locator("#sources")).toContainText(/Snapshot from /);
    await expect(page.locator("[data-summary-pills]")).toBeVisible();
    await axe();
  });

  test("a building the snapshots do not hold: incomplete, never 'nothing found'", async ({ page, axe }) => {
    await page.goto(reportPath(PLACES.nycNotInSnapshot));
    const empty = page.locator('[data-part="empty"]');
    await expect(empty).toContainText(en["empty.incomplete.title"], PORTAL);
    await expect(empty).toContainText(en["empty.incomplete.body"]);
    await expect(page.locator("body")).not.toContainText(en["empty.none"]);
    await expect(empty.locator("button")).toHaveText(en["empty.retry"]);
    await axe();
  });
});

test("stale data: the notice and the badge when the data is older than its threshold", async ({ page, axe, portal }) => {
  // ten days after the recording (or after now, when live): past the dataset's seven days
  const start = portal.fixedAt === undefined ? Date.now() : Date.parse(portal.fixedAt);
  await page.clock.setFixedTime(new Date(start + 10 * DAY_MS));
  await page.goto(reportPath(PLACES.chicago));
  await expect(page.locator("h1")).toHaveText(PLACES.chicago.address, PORTAL);
  await expect(page.locator("body")).toContainText(en["notice.stale.title"]);
  await expect(badgeOf(page)).toContainText("It may be out of date.");
  await axe();
});

test("offline: the notice, and the report stays", async ({ page, axe, portal }) => {
  await page.goto(reportPath(PLACES.chicago));
  await expect(page.locator("h1")).toHaveText(PLACES.chicago.address, PORTAL);
  await portal.setOffline(true);
  await expect(page.locator("body")).toContainText(en["notice.offline.title"]);
  await expect(page.locator("[data-summary-pills]")).toBeVisible();
  await axe();
  await portal.setOffline(false);
  await expect(page.locator("body")).not.toContainText(en["notice.offline.title"]);
});

test("link not found: a broken report address", async ({ page, axe }) => {
  for (const path of ["/report/?city=nyc&place=not-a-place", "/report/?city=atlantis&place=nyc%3Ahpd-building%3A31602", "/report/"]) {
    await page.goto(path);
    const main = page.locator("main");
    await expect(main).toContainText(en["screen.notFound.title"]);
    await expect(main).toContainText(en["screen.notFound.body"]);
    await expect(main.locator("a")).toHaveText(en["screen.notFound.action"]);
    await expect(main.locator("a")).toHaveAttribute("href", "/");
    await axe();
  }
});
