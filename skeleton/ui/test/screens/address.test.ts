/**
 * kit-ui tasks 4.2 and 4.3: the report address (requirements 5.1 to 5.6), with property KU1: the round trip, and the
 * refusal of altered addresses.
 */
import { ReadPlaceInputSchema, type Equals } from "@civic-data-kit/adapters";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeMatch, encodeMatch, parseReportQuery, reportHref, type ReportTarget } from "../../src/screens/address";

const RUNS = { numRuns: 200 } as const;
const CONTROL_RE = /[\u0000-\u001F\u007F]/;

const key = fc.stringMatching(/^[a-z0-9]{1,8}(-[a-z0-9]{1,8}){0,2}$/);
const text = (maxLength: number) => fc.string({ unit: "grapheme", minLength: 1, maxLength }).filter((s) => !CONTROL_RE.test(s));
const equals: fc.Arbitrary<Equals> = fc.record({ column: fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,20}$/), value: fc.string({ unit: "grapheme", maxLength: 40 }).filter((s) => !CONTROL_RE.test(s)) });
const match = fc.dictionary(key, fc.array(equals, { minLength: 1, maxLength: 10 }), { minKeys: 1, maxKeys: 3 });
const app = fc.constantFrom("lease-check" as const, "inspection-finder" as const);

/** A target the driver accepts: an identifier place, or an `addr:` place with or without a match. */
const target: fc.Arbitrary<ReportTarget> = fc.oneof(
  fc.record({ city: key, scheme: key.filter((s) => s !== "addr"), value: text(60) }).map(({ city, scheme, value }) => ({ city, placeId: `${city}:${scheme}:${value}` })),
  fc.record({ city: key, value: text(100), match: fc.option(match, { nil: undefined }) }).map(({ city, value, match: m }) =>
    m === undefined ? { city, placeId: `${city}:addr:${value}` } : { city, placeId: `${city}:addr:${value}`, match: m },
  ),
);

const keysOf = (href: string): string[] => [...new URLSearchParams(href.split("?")[1]).keys()];

describe("reportHref", () => {
  it("writes /report/ with the city and the place, encoded for a URL", () => {
    expect(reportHref({ city: "nyc", placeId: "nyc:hpd-building:116247" })).toBe("/report/?city=nyc&place=nyc%3Ahpd-building%3A116247");
  });
  it("adds m only for an addr: place with a match", () => {
    const m = { "housing-violations": [{ column: "housenumber", value: "12" }] };
    expect(keysOf(reportHref({ city: "nyc", placeId: "nyc:addr:12 MAIN ST", match: m }))).toEqual(["city", "place", "m"]);
    expect(keysOf(reportHref({ city: "nyc", placeId: "nyc:hpd-building:1", match: m }))).toEqual(["city", "place"]);
    expect(keysOf(reportHref({ city: "nyc", placeId: "nyc:addr:12 MAIN ST" }))).toEqual(["city", "place"]);
  });
});

describe("encodeMatch and decodeMatch", () => {
  it("write base64url without padding, and read it back, for any text", () => {
    const m = { a: [{ column: "street", value: "CALLE ÑANDÚ 3 ½ 🏠" }] };
    const encoded = encodeMatch(m);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeMatch(encoded)).toEqual(m);
  });
  it("refuse text that is not base64url of UTF-8 JSON conditions", () => {
    for (const bad of ["@@", "a", btoa("not json"), btoa("[1]"), btoa('{"a":[{"column":"1x","value":"v"}]}'), btoa('{"__proto__":[]}'), btoa("\xff\xfe")]) {
      expect(decodeMatch(bad.replace(/=+$/, "")), bad).toBeUndefined();
    }
  });
});

describe("parseReportQuery", () => {
  it("reads a report address, with or without its question mark", () => {
    expect(parseReportQuery("?city=nyc&place=nyc%3Acamis%3A41147913", "inspection-finder")).toEqual({ city: "nyc", placeId: "nyc:camis:41147913" });
    expect(parseReportQuery("city=nyc&place=nyc%3Acamis%3A41147913", "inspection-finder")).toEqual({ city: "nyc", placeId: "nyc:camis:41147913" });
  });
  it("refuses an address with another key, a repeated key, or no city or place", () => {
    for (const bad of ["", "?city=nyc", "?place=nyc%3Ax%3A1", "?city=nyc&place=nyc%3Ax%3A1&utm_source=mail", "?city=nyc&city=nyc&place=nyc%3Ax%3A1", "?city=nyc&place=nyc%3Ax%3A1&q=12+main"]) {
      expect(parseReportQuery(bad, "lease-check"), bad).toBeUndefined();
    }
  });
  it("refuses what the driver would refuse", () => {
    expect(parseReportQuery("?city=NYC&place=NYC%3Ax%3A1", "lease-check")).toBeUndefined();
    expect(parseReportQuery("?city=nyc&place=chicago%3Ax%3A1", "lease-check")).toBeUndefined();
    expect(parseReportQuery(`?city=nyc&place=nyc%3Ax%3A1&m=${encodeMatch({ a: [{ column: "c", value: "v" }] })}`, "lease-check")).toBeUndefined();
  });
});

describe("KU1: report address", () => {
  it("parseReportQuery(reportHref(t)) equals t, m is present exactly for addr: places with a match, and no other key appears", () => {
    fc.assert(
      fc.property(target, app, (t, a) => {
        const href = reportHref(t);
        expect(href.startsWith("/report/?")).toBe(true);
        const keys = keysOf(href);
        expect(keys.every((k) => k === "city" || k === "place" || k === "m")).toBe(true);
        expect(keys.includes("m")).toBe(t.match !== undefined);
        expect(parseReportQuery(href.slice("/report/".length), a)).toEqual(t);
      }),
      RUNS,
    );
  });

  it("returns undefined for any altered address the driver would refuse", () => {
    type Alter = (q: URLSearchParams, t: ReportTarget) => void;
    const alterations: Alter[] = [
      (q) => q.append("utm_source", "x"),
      (q) => q.append("city", q.get("city") ?? ""),
      (q) => q.delete("city"),
      (q) => q.delete("place"),
      (q) => q.set("city", `${q.get("city") ?? ""}X`),
      (q) => q.set("place", `other${q.get("place") ?? ""}`),
      (q) => q.set("place", `${q.get("city") ?? ""}:`),
      (q) => q.set("m", `${q.get("m") ?? "e30"}!`),
      // A match on an identifier place: the place is made an identifier place first when it is an addr: one.
      (q, t) => {
        q.set("place", t.placeId.replace(":addr:", ":hpd-building:"));
        q.set("m", encodeMatch({ a: [{ column: "c", value: "v" }] }));
      },
      (q) => q.set("m", encodeMatch({ a: Array.from({ length: 11 }, () => ({ column: "c", value: "v" })) })),
    ];
    fc.assert(
      fc.property(target, app, fc.nat({ max: alterations.length - 1 }), (t, a, i) => {
        const query = new URLSearchParams(reportHref(t).split("?")[1]);
        (alterations[i] as Alter)(query, t);
        const parsed = parseReportQuery(query.toString(), a);
        // Every alteration here gives an address the driver refuses, or one with a key the address never holds.
        const city = query.getAll("city");
        const place = query.getAll("place");
        const m = query.get("m");
        const decoded = m === null ? undefined : decodeMatch(m);
        const driverRefuses =
          city.length !== 1 ||
          place.length !== 1 ||
          [...query.keys()].some((k) => k !== "city" && k !== "place" && k !== "m") ||
          (m !== null && decoded === undefined) ||
          !ReadPlaceInputSchema.safeParse({ city: city[0], app: a, placeId: place[0], ...(decoded === undefined ? {} : { match: decoded }) }).success;
        expect(driverRefuses, `alteration ${i}`).toBe(true);
        expect(parsed, `alteration ${i}`).toBeUndefined();
      }),
      RUNS,
    );
  });
});
