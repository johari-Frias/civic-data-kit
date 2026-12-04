/** kit-ui task 4.1: the driver in the browser, its result checks and the online state (requirements 4.1, 4.2, 4.3, 4.5). */
import type { DataDriver, PlaceReport, ReadPlaceInput, SearchInput } from "@civic-data-kit/adapters";
import { ok } from "@civic-data-kit/core";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAppBundles } from "../../server";
import { appDriver, checkPlaceReport, checkSearchResult, DriverResultError, liveCitiesOf, liveDriverOf, useOnline } from "../../src/screens/data";

const bundles = loadAppBundles("lease-check");
const nyc = bundles.filter((b) => b.key === "nyc");

function emptyReport(): PlaceReport {
  return { records: [], rejects: [], questions: [], datasets: [], stale: false, complete: false };
}

describe("liveCitiesOf", () => {
  it("validates each bundle into a live city with the app's mappings", () => {
    const [city] = liveCitiesOf(nyc);
    expect(city?.city.key).toBe("nyc");
    expect(city?.mappings.map((m) => m.datasetKey)).toEqual(["housing-complaints", "housing-violations"]);
  });
  it("throws for a bundle that fails parseLiveCity, naming it", () => {
    expect(() => liveCitiesOf([{ key: "broken", city: {}, mappings: [], glossary: [], snapshots: [] }])).toThrow('The city bundle "broken" is invalid');
  });
});

describe("appDriver", () => {
  it("always reads the app's datasets, whatever app the caller names", async () => {
    const seen: Array<SearchInput | ReadPlaceInput> = [];
    const inner: DataDriver = {
      search: async (input) => {
        seen.push(input);
        return ok({ hits: [], datasets: [] });
      },
      readPlace: async (input) => {
        seen.push(input);
        return ok(emptyReport());
      },
    };
    const driver = appDriver(inner, { app: "lease-check" });
    await driver.search({ city: "nyc", app: "inspection-finder", text: "abc", limit: 8 });
    await driver.readPlace({ city: "nyc", app: "inspection-finder", placeId: "nyc:hpd-building:1" });
    expect(seen.map((s) => s.app)).toEqual(["lease-check", "lease-check"]);
  });

  it("treats a result that fails core's schemas as an error", async () => {
    const bad = { ...emptyReport(), records: [{ id: "x" }] } as unknown as PlaceReport;
    const inner: DataDriver = {
      search: async () => ok({ hits: [{ place: { placeId: "nyc:x:1" } as never }], datasets: [] }),
      readPlace: async () => ok(bad),
    };
    const driver = appDriver(inner, { app: "lease-check" });
    await expect(driver.search({ city: "nyc", app: "lease-check", text: "abc", limit: 8 })).rejects.toBeInstanceOf(DriverResultError);
    await expect(driver.readPlace({ city: "nyc", app: "lease-check", placeId: "nyc:hpd-building:1" })).rejects.toBeInstanceOf(DriverResultError);
  });

  it("passes refusals through unchanged", async () => {
    const inner: DataDriver = {
      search: async () => ({ ok: false, problems: [{ path: "text", message: "too long" }] }),
      readPlace: async () => ({ ok: false, problems: [{ path: "placeId", message: "bad" }] }),
    };
    const driver = appDriver(inner, { app: "lease-check" });
    expect(await driver.search({ city: "nyc", app: "lease-check", text: "x", limit: 1 })).toEqual({ ok: false, problems: [{ path: "text", message: "too long" }] });
  });
});

describe("checkSearchResult and checkPlaceReport", () => {
  it("accept valid results", () => {
    expect(checkSearchResult({ hits: [], datasets: [] })).toEqual({ hits: [], datasets: [] });
    expect(checkPlaceReport(emptyReport())).toEqual(emptyReport());
  });
  it("refuse a bad place or summary", () => {
    expect(() => checkPlaceReport({ ...emptyReport(), place: { placeId: "x" } as never })).toThrow(DriverResultError);
    expect(() => checkPlaceReport({ ...emptyReport(), summary: { total: -1 } as never })).toThrow(DriverResultError);
  });
});

describe("liveDriverOf", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves the bundled snapshot when the portal does not answer, and makes requests only to the mappings' portal", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      urls.push(String(input instanceof Request ? input.url : input));
      throw new TypeError("fetch failed");
    });
    const driver = liveDriverOf(nyc, { app: "lease-check" });
    const result = await driver.readPlace({ city: "nyc", app: "lease-check", placeId: "nyc:hpd-building:116247" });
    if (!result.ok) throw new Error("refused");
    expect(result.value.datasets.map((d) => [d.datasetKey, d.read, d.covered])).toEqual([
      ["housing-complaints", "snapshot", true],
      ["housing-violations", "snapshot", true],
    ]);
    expect(result.value.datasets.every((d) => d.snapshotTakenAt !== undefined)).toBe(true);
    expect(result.value.records.length).toBeGreaterThan(0);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(new URL(url).origin).toBe("https://data.cityofnewyork.us");
  }, 60_000);
});

describe("useOnline", () => {
  it("counts as online on the server", () => {
    function Probe(): string {
      return useOnline() ? "online" : "offline";
    }
    expect(renderToStaticMarkup(<Probe />)).toBe("online");
  });
});
