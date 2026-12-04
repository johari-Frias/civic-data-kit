/**
 * Offline (kit-ui task 17.1, requirements 18.1 to 18.3), with the browser context set offline. Every screen shows the
 * offline notice while the browser is offline and drops it when the browser is back online. A report already shown
 * stays, and a report read while offline comes from the snapshots bundled with the app.
 *
 * The screens with no portal request (Home, Method and sources, Saved, Glossary, a report link that cannot be read) need no
 * recording. The report journey replays the New York recordings of `states.spec.ts` ("offline: the report keeps what
 * was loaded and says the browser is offline"), so nothing was recorded. The new report, Chicago's `AMERICANO`, is in
 * Chicago's snapshot, taken before that recording. It is opened with the browser's forward button on a history entry
 * of the same page, the only way a static page reads another report without loading a page from the network (kit-ui
 * decision 11, plain links; `popstate` in `report.tsx`). Every portal request reads an Inspection Finder dataset (IF4).
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { AMERICANO, axeBothThemes, if4Problems, NAPKIN, reportPath, templateRe } from "./journey";

const DATA_WAIT = { timeout: 30_000 };

test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

const offlineNotice = (page: Page) => page.getByText(en["notice.offline.title"]);
const shown = (page: Page) => page.getByRole("status").filter({ hasText: en["screen.report.shown"] });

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
  test(`${screen.name}: the offline notice while offline, gone once back online`, async ({ page, portal, axe }) => {
    await page.goto(screen.path, { waitUntil: "networkidle" });
    await expect(page.locator("footer"), screen.name).toBeVisible();
    await expect(offlineNotice(page), screen.name).toHaveCount(0);
    await portal.setOffline(true);
    await expect(offlineNotice(page), screen.name).toBeVisible();
    await expect(page.getByText(en["notice.offline.body"]), screen.name).toBeVisible();
    await axeBothThemes(page, axe);
    await portal.setOffline(false);
    await expect(offlineNotice(page), screen.name).toHaveCount(0);
  });
}

test.describe("a report", () => {
  test.use({ journey: "states-offline-the-report-keeps-what-was-loaded-and-says-the-browser-is-offline" });

  test("the report shown stays, and a new report read while offline comes from the bundled snapshots", async ({ page, portal, axe }) => {
    await page.goto(reportPath(NAPKIN));
    await expect(shown(page)).toHaveCount(1, DATA_WAIT);
    await expect(page.getByText(en["notice.snapshot.title"])).toHaveCount(0);

    await portal.setOffline(true);
    await expect(offlineNotice(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName);

    // A history entry for a Chicago business on this page, then back and forward: the forward step reads it.
    await page.evaluate((href) => window.history.pushState(null, "", href), reportPath(AMERICANO));
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName);
    await page.goForward();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(AMERICANO.tradeName, DATA_WAIT);
    await expect(offlineNotice(page)).toBeVisible();
    await expect(page.getByText(en["notice.snapshot.title"])).toBeVisible();
    await expect(page.getByText(templateRe(en["fresh.snapshot"])).first()).toBeVisible();
    await expect(page.locator('[data-part="records"] [data-record]').first()).toBeVisible();
    await axeBothThemes(page, axe);

    await portal.setOffline(false);
    await expect(offlineNotice(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(AMERICANO.tradeName);
  });
});
