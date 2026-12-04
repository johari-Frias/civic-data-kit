/**
 * Harness checks on each app's built pages (kit-ui task 9): the strict static server, and the Method and sources
 * screen of task 8 in every browser and size. The app journeys of the app specs live in `<app>/`.
 */
import inspectionConfig from "../../../../apps/inspection-finder/app.config";
import inspectionEn from "../../../../apps/inspection-finder/messages/en";
import leaseConfig from "../../../../apps/lease-check/app.config";
import leaseEn from "../../../../apps/lease-check/messages/en";
import { en } from "../../src/messages/en";
import { expect, test } from "../fixtures";
import { measureLayout } from "../screens";

test("Home and Method and sources load, each with one top-level heading", async ({ page }) => {
  const home = await page.goto("/");
  expect(home?.status()).toBe(200);
  await expect(page.locator("main#main")).toHaveCount(1);
  const method = await page.goto("/method/");
  expect(method?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en["screen.method.title"]);
  await expect(page).toHaveTitle(new RegExp(`^${en["screen.method.title"]} · `));
});

test("an address that is not a page gets the 404 page, with no fallback to another page @replay", async ({ page }) => {
  for (const path of ["/method", "/no-such-page/", "/method/index"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: en["screen.method.title"] })).toHaveCount(0);
  }
});

test("Method and sources passes axe in both colour schemes", async ({ page, axe }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/method/");
    await axe();
  }
});

test("Method and sources marks its own footer link as the current page, and its back button goes to Home", async ({ page }) => {
  await page.goto("/method/");
  await expect(page.locator('footer a[aria-current="page"]')).toHaveAttribute("href", "/method/");
  await expect(page.getByRole("link", { name: en["screen.back"] })).toHaveAttribute("href", /^\/(\?city=[a-z0-9-]+)?$/);
  await expect(page.getByText(en["footer.disclaimer"])).toBeVisible();
});

// kit-ui task 13.2 (requirement 26.4): every page carries the app's description and its preview image for link
// previews, with the image's size and text, and the image is served by the app.
test("every page has the app's description and preview image for link previews", async ({ page, app, request }) => {
  const { config, messages } = app === "lease-check" ? { config: leaseConfig, messages: leaseEn } : { config: inspectionConfig, messages: inspectionEn };
  const meta = (attribute: "name" | "property", key: string) => page.locator(`head meta[${attribute}="${key}"]`);
  for (const path of ["/", "/method/", "/report/", "/saved/", "/glossary/"]) {
    await page.goto(path);
    await expect(meta("name", "description"), path).toHaveAttribute("content", messages.description);
    await expect(meta("property", "og:title"), path).toHaveAttribute("content", messages.appName);
    await expect(meta("property", "og:description"), path).toHaveAttribute("content", messages.description);
    await expect(meta("property", "og:type"), path).toHaveAttribute("content", "website");
    await expect(meta("property", "og:image:width"), path).toHaveAttribute("content", "1200");
    await expect(meta("property", "og:image:height"), path).toHaveAttribute("content", "630");
    await expect(meta("property", "og:image:alt"), path).toHaveAttribute("content", new RegExp(`^${messages.appName}, `));
    await expect(meta("name", "twitter:card"), path).toHaveAttribute("content", "summary_large_image");
    const image = await meta("property", "og:image").getAttribute("content");
    expect(image, path).toMatch(new RegExp(`^${config.siteUrl.replace(/[.]/g, "\\.")}/opengraph-image\\.png\\?[0-9a-f]+$`));
    const served = await request.get(new URL(image ?? "", page.url()).pathname);
    expect(served.status(), path).toBe(200);
    expect(served.headers()["content-type"], path).toContain("image/png");
  }
});

test("Method and sources has the designed layout", async ({ page }) => {
  await page.goto("/method/");
  expect(await measureLayout(page, "screen")).toEqual([]);
});
