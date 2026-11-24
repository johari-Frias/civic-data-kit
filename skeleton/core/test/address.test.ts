import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DIRECTIONS, ORDINAL_WORDS, STREET_SUFFIXES } from "../src/address-data";
import { normaliseAddress, normaliseToken, placeAddressKey } from "../src/address";
import { RUNS } from "./arbitraries";

describe("address tables", () => {
  it("map every output token to itself", () => {
    const outputs = [...Object.values(STREET_SUFFIXES), ...Object.values(DIRECTIONS), ...Object.values(ORDINAL_WORDS)];
    for (const token of outputs) expect(normaliseToken(token)).toBe(token);
  });

  it("have no key in more than one table", () => {
    const suffixes = new Set(Object.keys(STREET_SUFFIXES));
    for (const key of [...Object.keys(DIRECTIONS), ...Object.keys(ORDINAL_WORDS)]) expect(suffixes.has(key)).toBe(false);
  });
});

describe("normaliseAddress", () => {
  it("handles New York forms", () => {
    expect(normaliseAddress("413 CENTRAL PARK WEST")).toBe("413 CENTRAL PARK W");
    expect(normaliseAddress("413 Central Park W.")).toBe("413 CENTRAL PARK W");
    expect(normaliseAddress("1885 3 AVENUE")).toBe("1885 3 AVE");
    expect(normaliseAddress("1885 3rd Ave.")).toBe("1885 3 AVE");
    expect(normaliseAddress("37-12 82nd Street")).toBe("37-12 82 ST");
    expect(normaliseAddress("37 - 12  82ND   STREET")).toBe("37-12 82 ST");
    expect(normaliseAddress("1 Avenue of the Americas")).toBe("1 AVE OF THE AMERICAS");
    expect(normaliseAddress("12 First Avenue")).toBe("12 1 AVE");
  });

  it("removes accents and punctuation and spells out &", () => {
    expect(normaliseAddress("Café Façade & Co.")).toBe("CAFE FACADE AND CO");
    expect(normaliseAddress("  12½ main st, apt-b ")).toBe("12 1/2 MAIN ST APT B");
  });

  it("builds a place key from address, locality and postcode", () => {
    expect(placeAddressKey("413 Central Park West", "Manhattan", "10025")).toBe("413 CENTRAL PARK W MANHATTAN 10025");
    expect(placeAddressKey("413 Central Park West", undefined, "")).toBe("413 CENTRAL PARK W");
  });
});

describe("Property P8: address normalisation is idempotent", () => {
  const tokens = fc.constantFrom("413", "37-12", "3RD", "Avenue", "ave.", "WEST", "n", "First", "&", "-", "/", "1/2", "Café", "ST", "PARK", "  ");
  const addressLike = fc.array(tokens, { maxLength: 8 }).map((t) => t.join(" "));

  it("holds for any Unicode string", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 40 }), (s) => {
        const once = normaliseAddress(s);
        expect(normaliseAddress(once)).toBe(once);
      }),
      RUNS,
    );
  });

  it("holds for address-like strings", () => {
    fc.assert(
      fc.property(addressLike, (s) => {
        const once = normaliseAddress(s);
        expect(normaliseAddress(once)).toBe(once);
      }),
      RUNS,
    );
  });
});
