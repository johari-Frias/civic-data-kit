/**
 * kit-ui task 13.1: sharing a report (requirements 26.1, 26.2, 26.3 and 26.6): the share sheet where the browser has
 * one, otherwise the copied link, otherwise the field; and the address shared holds only the report address.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseReportQuery } from "../../src/screens/address";
import { shareReport, shareUrl, type ShareNavigator } from "../../src/screens/logic/share";

const DATA = { title: "411 WEST 24 STREET · Building report · Lease Check", url: "https://lease.example.org/report/?city=nyc&place=nyc%3Ahpd-building%3A31602" };

/** A navigator that records what it was asked to do. */
function navigator(options: { share?: "ok" | "abort" | "fail"; canShare?: boolean; clipboard?: "ok" | "fail" }): ShareNavigator & { shared: unknown[]; copied: string[] } {
  const nav: ShareNavigator & { shared: unknown[]; copied: string[] } = { shared: [], copied: [] };
  if (options.share !== undefined) {
    nav.share = async (data) => {
      nav.shared.push(data);
      if (options.share === "abort") throw Object.assign(new Error("closed"), { name: "AbortError" });
      if (options.share === "fail") throw Object.assign(new Error("not allowed"), { name: "NotAllowedError" });
    };
  }
  if (options.canShare !== undefined) nav.canShare = () => options.canShare === true;
  if (options.clipboard !== undefined) {
    nav.clipboard = {
      writeText: async (text) => {
        nav.copied.push(text);
        if (options.clipboard === "fail") throw new Error("denied");
      },
    };
  }
  return nav;
}

describe("shareReport", () => {
  it("offers the share sheet with the title and the address where the browser has one", async () => {
    const nav = navigator({ share: "ok", clipboard: "ok" });
    expect(await shareReport(nav, DATA)).toBe("shared");
    expect(nav.shared).toEqual([DATA]);
    expect(nav.copied).toEqual([]);
  });
  it("does nothing else when the user closes the share sheet", async () => {
    const nav = navigator({ share: "abort", clipboard: "ok" });
    expect(await shareReport(nav, DATA)).toBe("cancelled");
    expect(nav.copied).toEqual([]);
  });
  it("copies the address when the share sheet fails or cannot share it", async () => {
    const failing = navigator({ share: "fail", clipboard: "ok" });
    expect(await shareReport(failing, DATA)).toBe("copied");
    expect(failing.copied).toEqual([DATA.url]);
    const refusing = navigator({ share: "ok", canShare: false, clipboard: "ok" });
    expect(await shareReport(refusing, DATA)).toBe("copied");
    expect(refusing.shared).toEqual([]);
  });
  it("copies the address without a share sheet", async () => {
    const nav = navigator({ clipboard: "ok" });
    expect(await shareReport(nav, DATA)).toBe("copied");
    expect(nav.copied).toEqual([DATA.url]);
  });
  it("asks for the field when neither works", async () => {
    expect(await shareReport(navigator({}), DATA)).toBe("field");
    expect(await shareReport(navigator({ clipboard: "fail" }), DATA)).toBe("field");
    expect(await shareReport(navigator({ share: "fail", clipboard: "fail" }), DATA)).toBe("field");
    expect(await shareReport(undefined, DATA)).toBe("field");
  });
});

describe("shareUrl", () => {
  it("is the report address on the page's origin, with no hash and no other parameter", () => {
    expect(shareUrl("https://lease.example.org", { city: "nyc", placeId: "nyc:hpd-building:31602" })).toBe(DATA.url);
    const m = { "housing-violations": [{ column: "housenumber", value: "12" }] };
    const url = new URL(shareUrl("https://lease.example.org", { city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: m }));
    expect(url.hash).toBe("");
    expect([...url.searchParams.keys()]).toEqual(["city", "place", "m"]);
    expect(parseReportQuery(url.search, "lease-check")).toEqual({ city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: m });
  });
  it("for any place, holds only city, place and, for an addr: place, m (200 cases)", () => {
    const key = fc.stringMatching(/^[a-z0-9]{1,8}(-[a-z0-9]{1,8}){0,2}$/);
    fc.assert(
      fc.property(key, key.filter((s) => s !== "addr"), fc.string({ minLength: 1, maxLength: 30 }).filter((s) => !/[\u0000-\u001F\u007F]/.test(s)), (city, scheme, value) => {
        const url = new URL(shareUrl("https://app.example.org", { city, placeId: `${city}:${scheme}:${value}` }));
        expect(url.origin).toBe("https://app.example.org");
        expect(url.pathname).toBe("/report/");
        expect([...url.searchParams.keys()]).toEqual(["city", "place"]);
        expect(url.searchParams.get("place")).toBe(`${city}:${scheme}:${value}`);
      }),
      { numRuns: 200 },
    );
  });
});
