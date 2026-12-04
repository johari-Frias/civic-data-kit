/**
 * Bugfix `load-time-zone`, property TZ2: with the browser set to a time zone, the report's exact load time is the
 * load time in that zone, followed by the zone's short name. It replays the recorded New York report, where the clock
 * is fixed to the recording time, so the load time is known.
 */
import { expect, test } from "../fixtures";
import { PLACES, reportPath } from "./data";
const PORTAL = { timeout: 45_000 };
/** The same fields `formatDateTime` names, written out here so the test does not reuse the code it checks. */
const exact = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone }).format(new Date(iso));
for (const timezoneId of ["America/New_York", "Asia/Tokyo"]) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ journey: "report-the-recorded-counts-labels-dates-and-load-time-replay", timezoneId });
    test("the load time is in the browser's time zone, with the zone named @replay", async ({ page, portal }) => {
      expect(portal.fixedAt, "the replay fixes the clock").toBeDefined();
      await page.goto(reportPath(PLACES.nycBoth));
      await expect(page.locator("h1")).toHaveText(PLACES.nycBoth.address, PORTAL);
      await expect(page.locator("main")).toContainText(`Loaded ${exact(portal.fixedAt as string, timezoneId)}`, PORTAL);
    });
  });
}
