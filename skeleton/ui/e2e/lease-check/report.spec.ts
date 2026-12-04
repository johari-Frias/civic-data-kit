/**
 * Lease Check building report (lease-check task 3.2, requirements 3.2, 5.2, 5.3, 5.5, 5.6 and 16.2), in New York City
 * and Chicago: the title, the open and closed counts by severity with the city's labels, the most recent record date,
 * the open records, the full list with a link to the official record for every record, the freshness badge and the
 * sources, and that the counts equal the records listed. Property LC4: every portal request reads a Lease Check
 * dataset. The checks that hold on any data run live too; exact recorded values are in the tests tagged @replay,
 * which share their journey's recordings.
 */
import type { Page } from "@playwright/test";
import { en } from "../../src/messages/en";
import { expect, test, type PortalControl } from "../fixtures";
import { leaseMessages as lc, notLeaseCheckData, NYC_REPORT_JOURNEY, openNycReportThroughSearch, PLACES, portalRequestCount, reportPath } from "./data";

const PORTAL = { timeout: 45_000 };

test.describe.configure({ timeout: 120_000 });

test.afterEach(async ({ portal, baseURL }) => {
  const origin = new URL(baseURL ?? "http://invalid").origin;
  expect(portalRequestCount(portal.requests, origin), "the report read the portal").toBeGreaterThan(0);
  expect(notLeaseCheckData(portal.requests, origin), "LC4: portal requests that do not read a Lease Check dataset").toEqual([]);
});

/** What the report shows, read from its markup. */
interface Shown {
  pills: { open: number; closed: number; other: number };
  severityRows: Array<{ severity: string; label: string; open: number; closed: number; other: number }>;
  mostRecent: string | undefined;
  openRows: number;
  rows: Array<{ status: string; date: string; href: string }>;
  sources: Array<{ key: string; name: string }>;
  badge: { text: string; dateTime: string } | undefined;
}

async function readShown(page: Page): Promise<Shown> {
  return page.evaluate(() => {
    const count = (text: string | null | undefined): number => Number.parseInt((text ?? "").replace(/[^\d]/g, ""), 10) || 0;
    const pillCounts = (root: Element | null) => {
      const pills = [...(root?.querySelectorAll(":scope > span, :scope > div > span") ?? [])].map((p) => p.textContent ?? "");
      return {
        open: count(pills.find((p) => / open$/.test(p))),
        closed: count(pills.find((p) => / closed$/.test(p))),
        other: count(pills.find((p) => !/ (open|closed)$/.test(p))),
      };
    };
    const summary = document.querySelector("[data-summary-pills]");
    const rowsOf = (part: string) => [...document.querySelectorAll(`[data-part="${part}"] [data-record]`)];
    const badgeTime = document.querySelector("main h1 ~ p time");
    return {
      pills: pillCounts(summary),
      severityRows: [...document.querySelectorAll("[data-severity-row]")].map((row) => ({
        severity: row.getAttribute("data-severity-row") ?? "",
        label: row.querySelector(":scope > div:first-child")?.textContent ?? "",
        ...pillCounts(row.querySelector(":scope > div:last-child")),
      })),
      mostRecent: summary?.parentElement?.querySelector(":scope > p > time")?.getAttribute("datetime") ?? undefined,
      openRows: rowsOf("open-records").length,
      rows: rowsOf("records").map((row) => ({
        status: row.querySelector(":scope > div:first-child > span:first-child")?.textContent ?? "",
        date: row.querySelector(":scope > div:first-child > time")?.getAttribute("datetime") ?? "",
        href: row.querySelector("a")?.getAttribute("href") ?? "",
      })),
      sources: [...document.querySelectorAll("#sources [data-source]")].map((s) => ({ key: s.getAttribute("data-source") ?? "", name: s.querySelector("p")?.textContent ?? "" })),
      badge: badgeTime === null ? undefined : { text: badgeTime.closest("p")?.textContent ?? "", dateTime: badgeTime.getAttribute("datetime") ?? "" },
    };
  });
}

/** Opens a report, checks what holds on any data, shows the full list, and returns what the report shows. */
async function openAndCheck(page: Page, axe: () => Promise<void>, portal: PortalControl, place: { city: string; placeId: string; address: string }, datasets: Array<{ key: string; name: string }>, open: () => Promise<unknown> = () => page.goto(reportPath(place))): Promise<Shown> {
  await open();
  await expect(page.locator("h1")).toHaveText(place.address, PORTAL);
  await expect(page.locator("main")).toContainText(en["screen.report.shown"]);
  await expect(page.locator("header")).toContainText(lc.report.title);
  await axe();

  const first = await readShown(page);
  const total = first.pills.open + first.pills.closed + first.pills.other;
  expect(total, "the report has records").toBeGreaterThan(0);
  // the open list holds exactly the open records, then the link to the full list
  expect(first.openRows).toBe(first.pills.open);
  const seeAll = page.locator('[data-part="open-records"] a[href="#all-records"]');
  await expect(seeAll).toHaveText(`See all ${total} reports`);
  const requestsBefore = portal.requests.length;
  await seeAll.click();
  // the full list opens from the records already read: no loading state and no new request
  await expect(page.locator('[data-part="records"] h2')).toHaveText(lc.report.allHeading ?? "");
  await expect(page.locator("main")).not.toContainText(en["loading.message"]);
  expect(portal.requests.length, "requests made by opening the full list").toBe(requestsBefore);
  await expect(page.locator('[data-part="records"] [data-record]')).toHaveCount(total);
  await axe();

  const shown = await readShown(page);
  // the counts equal the records listed
  const by = (status: string) => shown.rows.filter((r) => r.status === status).length;
  expect({ open: by(en["status.open"]), closed: by(en["status.closed"]), other: by(en["status.other"]) }).toEqual(shown.pills);
  // the severity rows add up to the totals
  if (shown.severityRows.length > 0) {
    const sum = (k: "open" | "closed" | "other") => shown.severityRows.reduce((n, r) => n + r[k], 0);
    expect({ open: sum("open"), closed: sum("closed"), other: sum("other") }).toEqual(shown.pills);
  }
  // newest first, and the most recent date is the newest record's
  const times = shown.rows.map((r) => Date.parse(r.date));
  expect(times.every((t, i) => i === 0 || t <= (times[i - 1] as number)), "rows newest first").toBe(true);
  expect(shown.mostRecent).toBe(shown.rows[0]?.date);
  // every record links to its official record
  for (const row of shown.rows) expect(row.href, "official record link").toMatch(/^https:\/\//);
  // the freshness badge shows when the data was loaded
  expect(shown.badge?.text).toMatch(/^Loaded /);
  expect(Number.isNaN(Date.parse(shown.badge?.dateTime ?? ""))).toBe(false);
  // the sources list every dataset of the city's housing records
  expect([...shown.sources].sort((a, b) => a.key.localeCompare(b.key))).toEqual(datasets);
  return shown;
}

const NYC_DATASETS = [
  { key: "housing-complaints", name: lc.datasets?.["housing-complaints"] ?? "" },
  { key: "housing-violations", name: lc.datasets?.["housing-violations"] ?? "" },
];
const CHICAGO_DATASETS = [{ key: "building-violations", name: "Chicago violation records" }];

// New York opens its report through search and replays that journey's recordings (data.ts, NYC_REPORT_JOURNEY).
test.describe("New York", () => {
  test.use({ journey: NYC_REPORT_JOURNEY });

  test("a building with open and closed records in both datasets", async ({ page, axe, portal }) => {
    const shown = await openAndCheck(page, axe, portal, PLACES.nycBoth, NYC_DATASETS, () => openNycReportThroughSearch(page));
    expect(shown.pills.open).toBeGreaterThan(0);
    expect(shown.pills.closed).toBeGreaterThan(0);
    // each New York severity row names the city's own labels
    for (const row of shown.severityRows) expect(row.label).toMatch(/City's labels?: /);
  });

  test("the recorded counts, labels, dates and load time @replay", async ({ page, axe, portal }) => {
    const shown = await openAndCheck(page, axe, portal, PLACES.nycBoth, NYC_DATASETS, () => openNycReportThroughSearch(page));
    expect(shown.pills).toEqual({ open: 3, closed: 16, other: 0 });
    expect(shown.severityRows.map((r) => [r.severity, r.label, r.open, r.closed])).toEqual([
      ["high", "HighCity's label: C", 0, 3],
      ["medium", "MediumCity's label: B", 1, 0],
      ["low", "LowCity's label: A", 1, 2],
      ["unknown", "Not ratedCity's labels: EMERGENCY, IMMEDIATE EMERGENCY, NON EMERGENCY", 1, 11],
    ]);
    expect(shown.mostRecent?.slice(0, 10)).toBe("2026-10-28");
    await expect(page.locator("main h2").first()).toHaveText("3 things are still open here.");
    await expect(page.locator("[data-summary-pills]").locator("xpath=..")).toContainText("The city lists 16 records here as closed. The most recent record is from October 2026.");
    // in replay the clock is fixed to the recording time, so the data was loaded then (no fixed time when recording)
    if (portal.fixedAt !== undefined) expect(Date.parse(shown.badge?.dateTime ?? "")).toBe(Date.parse(portal.fixedAt));
    expect(shown.rows.filter((r) => r.href.startsWith("https://hpdonline.nyc.gov/hpdonline/building/31602/"))).toHaveLength(7);
  });
});

test.describe("Chicago", () => {
  test.use({ journey: "report-chicago" });

  test("a building with open and closed building violations", async ({ page, axe, portal }) => {
    const shown = await openAndCheck(page, axe, portal, PLACES.chicago, CHICAGO_DATASETS);
    expect(shown.pills.open).toBeGreaterThan(0);
    expect(shown.pills.closed).toBeGreaterThan(0);
  });

  test("the recorded counts and dates @replay", async ({ page, axe, portal }) => {
    const shown = await openAndCheck(page, axe, portal, PLACES.chicago, CHICAGO_DATASETS);
    expect(shown.pills).toEqual({ open: 5, closed: 5, other: 0 });
    expect(shown.mostRecent?.slice(0, 10)).toBe("2019-12-20");
  });
});
