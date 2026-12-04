/**
 * The look (kit-ui task 9.3, requirements 30.2 and 30.3): each screen shot at 390 by 844 and device scale factor 2 in
 * both themes, written beside its reference image in docs/reports/screens/<app>/index.html, with its designed sizes
 * measured. The report screen joins with the report journeys of the app specs. Serial, because each shot rewrites
 * the app's side-by-side page.
 */
import { expect, test } from "../fixtures";
import { measureLayout, shootScreen, type ScreenKind, type Theme } from "../screens";

test.describe.configure({ mode: "serial" });

const SCREENS: Array<{ name: string; path: string; kind: ScreenKind }> = [
  { name: "home", path: "/", kind: "home" },
  { name: "method", path: "/method/", kind: "screen" },
];

for (const { name, path, kind } of SCREENS) {
  for (const theme of ["light", "dark"] as Theme[]) {
    test(`${name} in the ${theme} theme`, async ({ page, app, axe }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(path);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await axe();
      expect(await measureLayout(page, kind)).toEqual([]);
      await shootScreen(page, { app, name, theme });
    });
  }
}
