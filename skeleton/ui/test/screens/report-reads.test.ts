/**
 * When the report reads its place again (`readsAgain`). Found by the Lease Check report journey (lease-check task
 * 3.2): "See all" opens #all-records, the browser fires popstate for it, and the report read the place again, showing
 * the loading state and repeating every portal request.
 */
import { describe, expect, it } from "vitest";
import { readsAgain } from "../../src/screens/report";

describe("readsAgain", () => {
  const search = "?city=nyc&place=nyc%3Ahpd-building%3A31602";

  it("reads on the first open", () => {
    expect(readsAgain(undefined, search)).toBe(true);
    expect(readsAgain(undefined, "")).toBe(true);
  });

  it("does not read again when only the hash changed, so the query string is the same", () => {
    expect(readsAgain(search, search)).toBe(false);
    expect(readsAgain("", "")).toBe(false);
  });

  it("reads again when the query string names another place or city, as Back and Forward can", () => {
    expect(readsAgain(search, "?city=nyc&place=nyc%3Ahpd-building%3A3")).toBe(true);
    expect(readsAgain(search, "?city=chicago&place=chicago%3Aproperty-group%3A1504")).toBe(true);
    expect(readsAgain(search, "")).toBe(true);
  });
});
