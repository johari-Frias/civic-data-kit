/**
 * Harness checks on each app's built pages (kit-ui task 9): the strict static server, and the Method and sources
 * screen of task 8 in every browser and size. The app journeys of the app specs live in `<app>/`.
 */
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

test("Method and sources has the designed layout", async ({ page }) => {
  await page.goto("/method/");
  expect(await measureLayout(page, "screen")).toEqual([]);
});
