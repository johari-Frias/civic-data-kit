/**
 * What the save, share and print journeys of both apps share (lease-check task 10, inspection-finder task 14; kit-ui
 * tasks 12 to 14): locators for the report actions of S2 and the top bar's share button, browser stubs for the share
 * sheet, the clipboard and the print dialog, and the shots of the undesigned screens S2, S5, S12 and the print layout.
 *
 * Every element is found by its markup and its wording checked with `toHaveText` or `toContainText`, as the journeys
 * of `lease-check/data.ts` explain (Firefox and axe with `getByRole` names).
 */
import type { Locator, Page } from "@playwright/test";
import type { App } from "@civic-data-kit/core";
import { en } from "../src/messages/en";
import { e2eMode, expect } from "./fixtures";
import { shootScreen, type Theme } from "./screens";

export const PORTAL = { timeout: 45_000 } as const;

export const saveChip = (page: Page): Locator => page.locator('[data-report-actions] button[data-action="save"]');
export const printChip = (page: Page): Locator => page.locator('[data-report-actions] button[data-action="print"]');
export const shareButton = (page: Page): Locator => page.locator(`header button[aria-label="${en["screen.share"]}"]`);
export const savedRow = (page: Page, placeId: string): Locator => page.locator(`main [data-saved="${placeId}"]`);

/** Opens a report and waits until it is shown, so its effects (the saved state, the share data) have run. */
export async function openReport(page: Page, path: string): Promise<void> {
  await page.goto(path);
  // The report's own live region is a child of main; parts may hold live regions of their own.
  await expect(page.locator('main > p[role="status"].sr-only')).toHaveText(en["screen.report.shown"], PORTAL);
}

/** The keys and the parsed value of this app's saved-places list in local storage. */
export async function storedSaved(page: Page, app: App): Promise<{ keys: string[]; value: unknown }> {
  return page.evaluate((key) => {
    const text = window.localStorage.getItem(key);
    return { keys: Object.keys(window.localStorage), value: text === null ? null : (JSON.parse(text) as unknown) };
  }, `cdk-saved:${app}`);
}

/** Makes every read and write of local storage throw, as a browser that blocks storage does. */
export async function blockStorage(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const fail = (): never => {
      throw new DOMException("blocked", "SecurityError");
    };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
  });
}

/** The ways a browser can share, replaced by stubs that record what they were given. */
export type ShareStub = "sheet" | "clipboard" | "neither";

export async function stubSharing(page: Page, stub: ShareStub): Promise<void> {
  await page.addInitScript((mode) => {
    const record = window as unknown as { __shared?: unknown[]; __copied?: string[] };
    record.__shared = [];
    record.__copied = [];
    const share = mode === "sheet" ? async (data: unknown) => void record.__shared?.push(data) : undefined;
    Object.defineProperty(Navigator.prototype, "share", { configurable: true, get: () => share });
    Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, get: () => (mode === "sheet" ? () => true : undefined) });
    const clipboard = {
      writeText: async (text: string) => {
        if (mode !== "clipboard") throw new DOMException("denied", "NotAllowedError");
        record.__copied?.push(text);
      },
    };
    Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true, get: () => clipboard });
  }, stub);
}

export async function shared(page: Page): Promise<{ shared: unknown[]; copied: string[] }> {
  return page.evaluate(() => {
    const record = window as unknown as { __shared?: unknown[]; __copied?: string[] };
    return { shared: record.__shared ?? [], copied: record.__copied ?? [] };
  });
}

/** Replaces the print dialog with a counter, so a journey can tell that it was asked for. */
export async function stubPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const record = window as unknown as { __printed?: number };
    record.__printed = 0;
    window.print = () => {
      record.__printed = (record.__printed ?? 0) + 1;
    };
  });
}

export async function printCalls(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __printed?: number }).__printed ?? 0);
}

/**
 * Shoots an undesigned screen for the owner's review (PLAN.md "Needs you"), in a replay run of the app's Chromium phone
 * project only, at 390 by 844 and the scale the project's journeys set, beside the reference images.
 */
export async function shootForReview(page: Page, project: string, app: App, name: string, theme: Theme): Promise<void> {
  if (e2eMode() !== "replay" || project !== `${app}-chromium-phone`) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await shootScreen(page, { app, name, theme });
}
