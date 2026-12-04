/**
 * The approved look (lease-check task 5.1, requirements 14.1, 14.2, 14.3 and 16.5): Home and the building report
 * measured against docs/design.md section 5 (`measureLayout`) in both themes, in every project, so at 390 and at 1280
 * CSS pixels wide, with axe. In a replay run, the Chromium phone project shoots the report at 390 by 844 and the
 * Chromium desktop project shoots Home and the report at 1280 by 800, at device scale factor 2, beside the reference
 * images in docs/reports/screens/lease-check/index.html. Home at 390 is shot by the `lease-check-look` project
 * (`look/screens.spec.ts`). The report is New York's `PLACES.nycBoth`, opened through search (`NYC_REPORT_JOURNEY`).
 */
import { e2eMode, expect, test } from "../fixtures";
import { measureLayout, shootScreen, type Theme } from "../screens";
import { fontsReady, notLeaseCheckData, NYC_REPORT_JOURNEY, openHome, openNycReportThroughSearch, PLACES } from "./data";

const PORTAL = { timeout: 45_000 };

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  expect(notLeaseCheckData(portal.requests, new URL(baseURL ?? "http://invalid").origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** How far the footer's text sits in from the main content's left edge, in CSS pixels. */
const footerInset = (page: import("@playwright/test").Page): Promise<number> =>
  page.evaluate(() => {
    const footer = document.querySelector("footer");
    const main = document.querySelector("main");
    return footer === null || main === null ? Number.NaN : footer.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(footer).paddingLeft) - main.getBoundingClientRect().left;
  });

/** The name a screen is shot under in this project, or undefined when this project does not shoot it. */
function shotName(project: string, screen: "home" | "report"): string | undefined {
  if (e2eMode() !== "replay") return undefined;
  if (project === "lease-check-chromium-phone" && screen === "report") return "report";
  if (project === "lease-check-chromium-desktop") return `${screen}-desktop`;
  return undefined;
}

for (const theme of ["light", "dark"] as Theme[]) {
  test(`Home in the ${theme} theme`, async ({ page, app, axe }, testInfo) => {
    await page.emulateMedia({ colorScheme: theme });
    await openHome(page, "/?city=nyc");
    await fontsReady(page);
    expect(await measureLayout(page, "home")).toEqual([]);
    // the reference HTML: Home's footer lines up with the page, the report's sits 4 px in
    expect(await footerInset(page)).toBeCloseTo(0, 1);
    await axe();
    const name = shotName(testInfo.project.name, "home");
    if (name !== undefined) await shootScreen(page, { app, name, theme });
  });

  test.describe(() => {
    test.use({ journey: NYC_REPORT_JOURNEY });

    test(`the report in the ${theme} theme`, async ({ page, app, axe }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme });
      await openNycReportThroughSearch(page);
      await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address, PORTAL);
      await fontsReady(page);
      expect(await measureLayout(page, "screen")).toEqual([]);
      expect(await footerInset(page)).toBeCloseTo(4, 1);
      await axe();
      const name = shotName(testInfo.project.name, "report");
      if (name !== undefined) await shootScreen(page, { app, name, theme });
    });
  });
}
