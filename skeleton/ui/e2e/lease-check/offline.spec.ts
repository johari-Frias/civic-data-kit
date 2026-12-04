/**
 * Offline (kit-ui task 17.1, requirements 18.1 to 18.3), with the browser context set offline. Every screen shows the
 * offline notice while the browser is offline and drops it when the browser is back online. A report already shown
 * stays, and a report read while offline comes from the snapshots bundled with the app.
 *
 * The screens with no portal request (Home, Method and sources, Saved, Glossary, a report link that cannot be read) need no
 * recording. The report journey replays the Chicago recordings of `states.spec.ts` ("offline: the notice, and the
 * report stays"), so nothing was recorded. The new report is opened with the browser's forward button on a history
 * entry of the same page, the only way a static page reads another report without loading a page from the network
 * (kit-ui decision 11, plain links; `popstate` in `report.tsx`). Every portal request reads a Lease Check dataset (LC4).
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { notLeaseCheckData, PLACES, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** The page's text, which holds the shell's notices. */
const notices = (page: Page) => page.locator("body");
/** The freshness badge of the address card: the line after the address and the city. */
const badgeOf = (page: Page) => page.locator("main h1 ~ p").last();

/** The screens that make no portal request, each by its address. */
const SCREENS = [
  { name: "Home", path: "/" },
  { name: "Method and sources", path: "/method/" },
  { name: "Saved", path: "/saved/" },
  { name: "Glossary", path: "/glossary/" },
  { name: "a report link that cannot be read", path: "/report/?city=nyc&place=not-a-place" },
] as const;

// One test per screen, so each starts in a fresh context: WebKit failed a page load just after the context came back
// online ("Failure when receiving data from the peer").
for (const screen of SCREENS) {
  test(`${screen.name}: the offline notice while offline, gone once back online`, async ({ page, axe, portal }) => {
    await page.goto(screen.path, { waitUntil: "networkidle" });
    await expect(page.locator("footer"), screen.name).toBeVisible();
    await expect(page.locator("body"), screen.name).not.toContainText(en["notice.offline.title"]);
    await portal.setOffline(true);
    await expect(notices(page), screen.name).toContainText(en["notice.offline.title"]);
    await expect(notices(page), screen.name).toContainText(en["notice.offline.body"]);
    await axe();
    await portal.setOffline(false);
    await expect(page.locator("body"), screen.name).not.toContainText(en["notice.offline.title"]);
  });
}

test.describe("a report", () => {
  test.use({ journey: "states-offline-the-notice-and-the-report-stays" });

  test("the report shown stays, and a new report read while offline comes from the bundled snapshots", async ({ page, axe, portal }) => {
    await page.goto(reportPath(PLACES.chicago));
    await expect(page.locator("h1")).toHaveText(PLACES.chicago.address, PORTAL);
    await expect(page.locator("body")).not.toContainText(en["notice.snapshot.title"]);

    await portal.setOffline(true);
    await expect(notices(page)).toContainText(en["notice.offline.title"]);
    await expect(page.locator("h1")).toHaveText(PLACES.chicago.address);
    await expect(page.locator("[data-summary-pills]")).toBeVisible();

    // A history entry for a New York building on this page, then back and forward: the forward step reads it.
    await page.evaluate((href) => window.history.pushState(null, "", href), reportPath(PLACES.nycBoth));
    await page.goBack();
    await expect(page.locator("h1")).toHaveText(PLACES.chicago.address);
    await page.goForward();
    await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address, PORTAL);
    await expect(notices(page)).toContainText(en["notice.offline.title"]);
    await expect(notices(page)).toContainText(en["notice.snapshot.title"]);
    await expect(badgeOf(page).locator("time")).toHaveAttribute("datetime", /^2026-11-26T/);
    await expect(badgeOf(page)).toContainText(/^Snapshot from /);
    await expect(page.locator("#sources")).toContainText(/Snapshot from /);
    await expect(page.locator("[data-summary-pills]")).toBeVisible();
    await axe();

    await portal.setOffline(false);
    await expect(page.locator("body")).not.toContainText(en["notice.offline.title"]);
    await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address);
  });
});
