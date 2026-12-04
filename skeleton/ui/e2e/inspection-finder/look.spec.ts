/**
 * The approved look (inspection-finder task 5.1, requirements 16.1, 16.2 and 18.5): Home and the business report
 * measured against Lease Check's layout (`measureLayout`, docs/design.md section 5) in both themes, in every project,
 * so at 390 and at 1280 CSS pixels wide, with axe. In the Chromium phone project of a replay run, the report is shot
 * at 390 by 844 and device scale factor 2 for the owner's review as design F2 (PLAN.md "Needs you"); Home (F1) is shot
 * by the `inspection-finder-look` project in `look/screens.spec.ts`.
 */
import { e2eMode, expect, test } from "../fixtures";
import { measureLayout, shootScreen, type Theme } from "../screens";
import { axeBothThemes, if4Problems, NAPKIN, reportPath } from "./journey";

const DATA_WAIT = { timeout: 30_000 };

test.use({ deviceScaleFactor: 2 });

// The live portals can take many seconds to answer (a Chicago name search about 8 s), so each test may take 90 s.
test.describe.configure({ timeout: 90_000 });

test.afterEach(({ portal }) => {
  expect(if4Problems(portal.requests), "property IF4: only Inspection Finder data").toEqual([]);
});

for (const theme of ["light", "dark"] as Theme[]) {
  test(`Home has Lease Check's layout in the ${theme} theme`, async ({ page, axe }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(`/?city=${NAPKIN.city}`);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(await measureLayout(page, "home")).toEqual([]);
    await axeBothThemes(page, axe);
  });

  test(`the report has Lease Check's layout in the ${theme} theme`, async ({ page, app, axe }, testInfo) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(reportPath(NAPKIN));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAPKIN.tradeName, DATA_WAIT);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(await measureLayout(page, "screen")).toEqual([]);
    await axeBothThemes(page, axe);
    if (e2eMode() === "replay" && testInfo.project.name === `${app}-chromium-phone`) {
      await page.emulateMedia({ colorScheme: theme });
      await shootScreen(page, { app, name: "report", theme });
    }
  });
}
